import { Link, useNavigate } from "@tanstack/react-router";
import { Fragment, useEffect, useId, useState } from "react";

import { podIconAt } from "../../data/pod-icons";
import { usePodSettings } from "../../data/pod-settings";
import {
  AcquaintanceNotFoundError,
  SelfAcquaintanceError,
  addAcquaintance,
  ensureUser,
  fetchRanking,
  type Ranking,
  type RankingEntry,
} from "../../lib/current-user";
import { AppTabs, AppWindow } from "../app-window";
import { Screen, ScreenBar } from "../screen";
import { POD_TABS } from "../tabs";
import { RankingArt } from "./orbit-art";
import { PodIcon } from "./pod-icon";

export type RankingView = "all" | "friends" | "daily";

const VIEWS: { id: RankingView; label: string; title: string; caption: string }[] = [
  { id: "all", label: "全体", title: "全体ランキング", caption: "学祭期間中のベストスコアで集計" },
  { id: "friends", label: "知り合い", title: "知り合いランキング", caption: "同じチームの人と、コードで追加した人" },
  { id: "daily", label: "デイリー", title: "デイリーランキング", caption: "その日のスコアだけで集計 · 毎日 0:00 にリセット" },
];

type LoadState = "loading" | "failed" | "ready";
type AddStatus = "idle" | "saving" | "not-found" | "self" | "failed";

/** ランキング.app。全体(上位15人+自分の周囲15人)・知り合い・デイリーを切り替える。表示中のタブはURLの?view=に持つ */
export function RankingScreen({ view }: { view: RankingView }) {
  const navigate = useNavigate();
  const [settings] = usePodSettings();
  const [myId, setMyId] = useState<number | null>(null);
  const [myCode, setMyCode] = useState<string | null>(null);
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const active = VIEWS.find((v) => v.id === view) ?? VIEWS[0];

  function load() {
    void ensureUser()
      .then((user) => {
        setMyId(user.id);
        setMyCode(user.friend_code ?? null);
        return fetchRanking(user.id);
      })
      .then((r) => {
        setRanking(r);
        setState("ready");
      }, () => setState("failed"));
  }

  useEffect(load, []);

  const entries = ranking ? (view === "friends" ? ranking.friends : mergeRanking(ranking)) : [];
  const myIndex = entries.findIndex((e) => e.id === myId);
  const me = myIndex >= 0 ? entries[myIndex] : null;
  // 全体は全掲載者の中での順位、知り合いは知り合いの中での順位
  const myPlace = me ? (view === "friends" ? { rank: myIndex + 1, of: entries.length } : { rank: me.rank, of: ranking?.total ?? null }) : null;

  return (
    <Screen
      headHeight={220}
      overlap={36}
      art={<RankingArt />}
      head={
        <>
          <ScreenBar />
          <h1 className="screen-heading">{active.title}</h1>
          {state === "ready" && view !== "daily" && myPlace && (
            <span className="screen-count screen-count--rank">
              {myPlace.rank}
              <span className="screen-count__total">位{myPlace.of !== null && ` / ${myPlace.of}人`}</span>
            </span>
          )}
        </>
      }
    >
      <AppWindow title="ランキング.app" flush>
        <div className="ranking-tools">
          <div className="segmented" role="group" aria-label="ランキングの種類">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                className="segmented__item"
                aria-pressed={v.id === view}
                onClick={() =>
                  navigate({ to: "/blast/ranking", search: v.id === "all" ? {} : { view: v.id }, replace: true })
                }
              >
                {v.label}
              </button>
            ))}
          </div>
          <span className="ranking-tools__caption">{active.caption}</span>
        </div>

        <div className="ranking-body">
          {view === "daily" ? (
            <div className="ranking-pending">
              <span className="ranking-pending__title">デイリーランキングは準備中です</span>
              <span className="hint">1回ごとのスコアを記録できるようになったら、ここに今日の順位が出ます。</span>
            </div>
          ) : state === "loading" ? (
            <span className="hint hint--center">読み込み中…</span>
          ) : state === "failed" ? (
            <>
              <span className="hint hint--center">読み込みに失敗しました</span>
              <button
                type="button"
                className="pod-name__retry"
                onClick={() => {
                  setState("loading");
                  load();
                }}
              >
                再試行
              </button>
            </>
          ) : (
            <>
              <Podium entries={entries.slice(0, 3)} myId={myId} />
              <RankingList entries={entries.slice(3)} myId={myId} offset={view === "friends" ? 4 : null} />
              {entries.length === 0 && <span className="hint hint--center">まだ誰も掲載されていません</span>}
              {view === "friends" && myId !== null && (
                <FriendCode
                  myId={myId}
                  myCode={myCode}
                  onAdded={() => void fetchRanking(myId).then(setRanking, () => {})}
                />
              )}
            </>
          )}
          <Link to="/blast" className="ranking-setting-link">
            ランキング掲載：{settings.ranked ? "ON" : "OFF"}（設定で変更）
          </Link>
        </div>

        {view !== "daily" && state === "ready" && (
          <div className="my-rank-bar">
            {me && myPlace ? (
              <>
                <span className="my-rank-bar__place">
                  {myPlace.rank}
                  <small>位</small>
                </span>
                <PodIcon icon={podIconAt(me.icon)} size={30} />
                <span className="my-rank-bar__name">
                  あなた<span className="you-tag">YOU</span>
                </span>
                <span className="my-rank-bar__score">{formatScore(me.high_score)}</span>
              </>
            ) : (
              <span className="my-rank-bar__off">ランキングに未掲載です。設定でオンにすると順位が出ます</span>
            )}
          </div>
        )}
      </AppWindow>
      <AppTabs label="Pod設定" tabs={POD_TABS} />
    </Screen>
  );
}

/** top(上位15人)とnearby(自分の周囲15人)を順位順に1本化する。重複する順位は1件にまとめる */
function mergeRanking({ top, nearby }: Ranking): RankingEntry[] {
  const byId = new Map(top.map((e) => [e.id, e]));
  for (const e of nearby) byId.set(e.id, e);
  return [...byId.values()].sort((a, b) => a.rank - b.rank);
}

function formatScore(score: string) {
  return BigInt(score).toLocaleString();
}

function displayName(entry: RankingEntry, myId: number | null) {
  return entry.id === myId ? "あなた" : entry.nickname;
}

const PODIUM_ORDER = [1, 0, 2];
const PODIUM_HEIGHT = [138, 124, 116];

/** 上位3人の表彰台。左から2位・1位・3位の順に並べる */
function Podium({ entries, myId }: { entries: RankingEntry[]; myId: number | null }) {
  if (entries.length === 0) return null;
  return (
    <ol className="podium">
      {PODIUM_ORDER.filter((i) => entries[i]).map((i) => {
        const e = entries[i];
        return (
          <li key={e.id} className="podium__step" data-place={i + 1} style={{ height: PODIUM_HEIGHT[i] }}>
            {i === 0 && (
              <svg className="podium__crown" width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">
                <path
                  d="M2 12 L3 3 L8 8 L11 1 L14 8 L19 3 L20 12 Z"
                  fill="#D9A85E"
                  stroke="#1B2238"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </svg>
            )}
            <span className="podium__badge">{i + 1}</span>
            <PodIcon icon={podIconAt(e.icon)} size={34} />
            <span className="podium__name">
              <span className="podium__nickname">{displayName(e, myId)}</span>
              <Tags entry={e} myId={myId} />
            </span>
            <span className="podium__score">{formatScore(e.high_score)}</span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * 4位以下の一覧。順位が飛ぶところ(上位と自分の周囲の間)は「⋯」を挟む。
 * offsetを渡すと、全体の順位ではなく一覧の中での順位(4, 5, ...)を出す(知り合い用)
 */
function RankingList({ entries, myId, offset }: { entries: RankingEntry[]; myId: number | null; offset: number | null }) {
  if (entries.length === 0) return null;
  return (
    <ol className="ranking-list">
      {entries.map((e, i) => (
        <Fragment key={e.id}>
          {offset === null && i > 0 && e.rank - entries[i - 1].rank > 1 && (
            <li className="ranking-gap" aria-hidden="true">
              ⋯
            </li>
          )}
          <li className="ranking-row" aria-current={e.id === myId ? "true" : undefined}>
            <span className="ranking-row__rank">{offset === null ? e.rank : offset + i}</span>
            <PodIcon icon={podIconAt(e.icon)} size={28} />
            <span className="ranking-row__name">
              <span className="ranking-row__nickname">{displayName(e, myId)}</span>
              <Tags entry={e} myId={myId} />
            </span>
            <span className="ranking-row__score">{formatScore(e.high_score)}</span>
          </li>
        </Fragment>
      ))}
    </ol>
  );
}

/** 自分にはYOU、同じチームの知り合いにはG(グループ)のタグを付ける */
function Tags({ entry, myId }: { entry: RankingEntry; myId: number | null }) {
  if (entry.id === myId) return <span className="you-tag">YOU</span>;
  if (entry.same_team)
    return (
      <span className="team-tag" title="同じチーム">
        G
      </span>
    );
  return null;
}

/** 自分の知り合いコードと、相手のコードで知り合いを追加する欄 */
function FriendCode({ myId, myCode, onAdded }: { myId: number; myCode: string | null; onAdded: () => void }) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<AddStatus>("idle");

  function submit() {
    const trimmed = code.trim();
    if (trimmed === "") return;
    setStatus("saving");
    void addAcquaintance(myId, trimmed).then(
      () => {
        setStatus("idle");
        setCode("");
        setOpen(false);
        onAdded();
      },
      (err: unknown) => {
        if (err instanceof AcquaintanceNotFoundError) setStatus("not-found");
        else if (err instanceof SelfAcquaintanceError) setStatus("self");
        else setStatus("failed");
      },
    );
  }

  return (
    <div className="friend-code">
      <div className="friend-code__row">
        <span className="stack friend-code__mine">
          <span className="friend-code__label">あなたの知り合いコード</span>
          <span className="friend-code__value">{myCode ?? "----"}</span>
        </span>
        {!open && (
          <button type="button" className="friend-code__open" onClick={() => setOpen(true)}>
            ＋ コードで追加
          </button>
        )}
      </div>
      {open && (
        <form
          className="friend-code__form"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label htmlFor={inputId} className="field-label">
            相手の知り合いコード
          </label>
          <span className="friend-code__inputs">
            <input
              id={inputId}
              className="pod-name__input friend-code__input"
              value={code}
              maxLength={4}
              autoCapitalize="characters"
              autoComplete="off"
              placeholder="7Q4K"
              disabled={status === "saving"}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setStatus("idle");
              }}
            />
            <button type="submit" className="go-button" disabled={status === "saving" || code.trim() === ""}>
              追加
            </button>
          </span>
          {status === "not-found" && <span className="pod-name__status">そのコードの人は見つかりませんでした</span>}
          {status === "self" && <span className="pod-name__status">自分のコードは追加できません</span>}
          {status === "failed" && <span className="pod-name__status">追加に失敗しました</span>}
        </form>
      )}
    </div>
  );
}
