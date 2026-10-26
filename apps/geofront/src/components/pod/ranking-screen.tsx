import { Link, getRouteApi, useNavigate } from "@tanstack/react-router";
import { Fragment, useEffect, useId, useRef, useState } from "react";

import { podIconAt } from "../../data/pod-icons";
import { usePodSettings } from "../../data/pod-settings";
import {
  AcquaintanceNotFoundError,
  SelfAcquaintanceError,
  addAcquaintance,
  ensureUser,
  fetchRanking,
  fetchUser,
  lookupFriendCode,
  rememberUser,
  type FriendCodeOwner,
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
type AddStep =
  | { step: "input"; error?: "not-found" | "self" | "failed" }
  | { step: "confirm"; owner: FriendCodeOwner; error?: "failed" }
  | { step: "done"; owner: FriendCodeOwner };

/** ランキング.app。全体(上位15人+自分の周囲15人)・知り合い・デイリーを切り替える。表示中のタブはURLの?view=に持つ */
const routeApi = getRouteApi("/_stage/blast/ranking");

export function RankingScreen() {
  const { view = "all" } = routeApi.useSearch();
  const navigate = useNavigate();
  const [settings] = usePodSettings();
  const [myId, setMyId] = useState<number | null>(null);
  const [myCode, setMyCode] = useState<string | null>(null);
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [addOpen, setAddOpen] = useState(false);
  const active = VIEWS.find((v) => v.id === view) ?? VIEWS[0];

  function load() {
    void ensureUser()
      .then((user) => {
        setMyId(user.id);
        setMyCode(user.friend_code ?? null);
        // 知り合いコード導入前に登録した人はキャッシュにコードがないので、サーバーの最新を取ってキャッシュも直す
        void fetchUser(user.id).then((latest) => {
          rememberUser(latest);
          setMyCode(latest.friend_code ?? null);
        }, () => {});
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
      overlay={
        addOpen &&
        myId !== null && (
          <AddFriendSheet
            myId={myId}
            myCode={myCode}
            onClose={() => setAddOpen(false)}
            onAdded={() => void fetchRanking(myId).then(setRanking, () => {})}
          />
        )
      }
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
              {view === "friends" && (
                <div className="friend-code">
                  <span className="stack friend-code__mine">
                    <span className="friend-code__label">あなたの知り合いコード</span>
                    <span className="friend-code__value">{myCode ?? "----"}</span>
                  </span>
                  <button
                    type="button"
                    className="friend-code__open"
                    aria-haspopup="dialog"
                    onClick={() => setAddOpen(true)}
                  >
                    ＋ コードで追加
                  </button>
                </div>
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
          <li
            key={e.id}
            className="podium__step"
            data-place={i + 1}
            aria-current={e.id === myId ? "true" : undefined}
            style={{ height: PODIUM_HEIGHT[i] }}
          >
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

const CODE_LENGTH = 4;

/** 知り合い追加.app。コード入力 → 相手の確認 → 完了 の3段階のシート */
function AddFriendSheet({
  myId,
  myCode,
  onClose,
  onAdded,
}: {
  myId: number;
  myCode: string | null;
  onClose: () => void;
  onAdded: () => void;
}) {
  const inputId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<AddStep>({ step: "input" });

  useEffect(() => {
    if (state.step === "input") inputRef.current?.focus();
    else sheetRef.current?.focus();
  }, [state.step]);

  function search() {
    if (code.length !== CODE_LENGTH) return;
    setBusy(true);
    void lookupFriendCode(code)
      .then(
        (owner) => setState(owner.id === myId ? { step: "input", error: "self" } : { step: "confirm", owner }),
        (err: unknown) =>
          setState({ step: "input", error: err instanceof AcquaintanceNotFoundError ? "not-found" : "failed" }),
      )
      .finally(() => setBusy(false));
  }

  function add(owner: FriendCodeOwner) {
    setBusy(true);
    void addAcquaintance(myId, owner.friend_code)
      .then(
        () => {
          setState({ step: "done", owner });
          onAdded();
        },
        (err: unknown) =>
          setState(
            err instanceof SelfAcquaintanceError ? { step: "input", error: "self" } : { step: "confirm", owner, error: "failed" },
          ),
      )
      .finally(() => setBusy(false));
  }

  return (
    <div
      className="sheet-backdrop"
      // コード入力中はキーボードが下半分を覆うので、シートを上に出す
      data-placement={state.step === "input" ? "top" : "bottom"}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div ref={sheetRef} className="sheet" role="dialog" aria-modal="true" aria-label="知り合いを追加" tabIndex={-1}>
        <div className="app-window__titlebar">
          <span className="app-window__rule" />
          <h2 className="app-window__title">知り合い追加.app</h2>
          <span className="app-window__rule" />
        </div>

        {state.step === "input" && (
          <form
            className="sheet__body add-friend"
            onSubmit={(e) => {
              e.preventDefault();
              search();
            }}
          >
            <span className="stack add-friend__intro">
              <label htmlFor={inputId} className="add-friend__title">
                相手のコードを入力
              </label>
              <span className="add-friend__lead">相手のランキング画面の「あなたの知り合いコード」に出ている4文字です。</span>
            </span>
            {/* 入力は1つのinputで受け、見た目だけ4マスに分けて出す */}
            <span className="code-boxes">
              {Array.from({ length: CODE_LENGTH }, (_, i) => (
                <span key={i} className="code-boxes__box" data-active={i === Math.min(code.length, CODE_LENGTH - 1)}>
                  {code[i] ?? ""}
                </span>
              ))}
              <input
                ref={inputRef}
                id={inputId}
                className="code-boxes__input"
                value={code}
                maxLength={CODE_LENGTH}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                inputMode="text"
                disabled={busy}
                onChange={(e) => {
                  setCode(e.target.value.replace(/[^0-9a-z]/gi, "").toUpperCase().slice(0, CODE_LENGTH));
                  setState({ step: "input" });
                }}
              />
            </span>
            {state.error === "not-found" && <span className="pod-name__status">そのコードの人は見つかりませんでした</span>}
            {state.error === "self" && <span className="pod-name__status">自分のコードは追加できません</span>}
            {state.error === "failed" && <span className="pod-name__status">通信に失敗しました。もう一度お試しください</span>}
            <div className="add-friend__mine">
              <span>相手にはあなたのコードを見せてね</span>
              <span className="add-friend__mine-code">{myCode ?? "----"}</span>
            </div>
            <div className="sheet__actions">
              <button type="button" className="sheet__cancel" onClick={onClose}>
                やめる
              </button>
              <button type="submit" className="sheet__apply" disabled={busy || code.length !== CODE_LENGTH}>
                さがす
              </button>
            </div>
          </form>
        )}

        {state.step === "confirm" && (
          <div className="sheet__body add-friend">
            <span className="add-friend__title">この人を知り合いに追加しますか？</span>
            <div className="friend-card">
              <span className="friend-card__icon">
                <PodIcon icon={podIconAt(state.owner.icon)} size={48} />
              </span>
              <span className="stack friend-card__text">
                <span className="friend-card__name">{state.owner.nickname}</span>
                <span className="friend-card__rank">
                  {state.owner.rank !== null ? `全体 ${state.owner.rank}位 · ` : "ランキング未掲載 · "}
                  <b>{formatScore(state.owner.high_score)}</b>
                </span>
                <span className="friend-card__code">CODE {state.owner.friend_code}</span>
              </span>
            </div>
            {state.error === "failed" && <span className="pod-name__status">追加に失敗しました。もう一度お試しください</span>}
            <div className="sheet__actions">
              <button type="button" className="sheet__cancel" onClick={() => setState({ step: "input" })}>
                ちがう
              </button>
              <button type="button" className="sheet__apply" disabled={busy} onClick={() => add(state.owner)}>
                知り合いに追加
              </button>
            </div>
          </div>
        )}

        {state.step === "done" && (
          <div className="sheet__body add-friend add-friend--done" aria-live="polite">
            <span className="add-friend__done-icon">
              <PodIcon icon={podIconAt(state.owner.icon)} size={52} />
              <span className="add-friend__done-check">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12l5 5 9-10" />
                </svg>
              </span>
            </span>
            <span className="stack">
              <span className="add-friend__title">{state.owner.nickname} を追加しました</span>
              <span className="add-friend__lead">知り合いランキングに表示されます</span>
            </span>
            <button type="button" className="sheet__apply sheet__apply--wide" onClick={onClose}>
              ランキングを見る
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
