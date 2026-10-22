import { Fragment, useEffect, useId, useState } from "react";

import {
  AcquaintanceNotFoundError,
  AmbiguousAcquaintanceError,
  addAcquaintance,
  ensureUser,
  fetchRanking,
  type AcquaintanceCandidate,
  type Ranking,
  type RankingEntry,
} from "../../lib/current-user";
import { AppTabs, AppWindow } from "../app-window";
import { POD_TABS } from "../tabs";
import { DeptChip, Screen, ScreenBar } from "../screen";
import { OrbitDebrisArt } from "./orbit-art";

type LoadState = "loading" | "failed" | "ready";
type RankingView = "all" | "friends";
type AddStatus = "idle" | "saving" | "not-found" | "failed";

/** ランキング.app。全体ランキング(上位15人+自分の周囲15人)と、知り合い全員の表示を切り替える */
export function RankingScreen() {
  const nameId = useId();
  const [myId, setMyId] = useState<number | null>(null);
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [view, setView] = useState<RankingView>("all");
  const [friendName, setFriendName] = useState("");
  const [addStatus, setAddStatus] = useState<AddStatus>("idle");
  const [candidates, setCandidates] = useState<AcquaintanceCandidate[] | null>(null);

  function load() {
    void ensureUser()
      .then((user) => {
        setMyId(user.id);
        return fetchRanking(user.id);
      })
      .then((r) => {
        setRanking(r);
        setState("ready");
      }, () => setState("failed"));
  }

  function retry() {
    setState("loading");
    load();
  }

  useEffect(load, []);

  function submitAddFriend(acquaintanceId?: number) {
    if (myId === null) return;
    const nickname = friendName.trim();
    if (acquaintanceId === undefined && nickname === "") return;

    setAddStatus("saving");
    setCandidates(null);
    void addAcquaintance(myId, acquaintanceId !== undefined ? { acquaintanceId } : { nickname }).then(
      () => {
        // 追加自体は成功しているので、直後の一覧再取得が失敗しても失敗扱いにしない
        setAddStatus("idle");
        setFriendName("");
        void fetchRanking(myId).then(setRanking, () => {});
      },
      (err: unknown) => {
        if (err instanceof AmbiguousAcquaintanceError) {
          setCandidates(err.candidates);
          setAddStatus("idle");
        } else if (err instanceof AcquaintanceNotFoundError) {
          setAddStatus("not-found");
        } else {
          setAddStatus("failed");
        }
      },
    );
  }

  return (
    <Screen
      headHeight={230}
      overlap={36}
      art={<OrbitDebrisArt variant="mission" />}
      head={
        <>
          <ScreenBar />
          <span className="stack">
            <h1 className="screen-heading">ランキング</h1>
            <DeptChip small showDept={false} />
          </span>
        </>
      }
    >
      <AppWindow title="ランキング.app">
        {state === "loading" && <span className="hint hint--center">読み込み中…</span>}
        {state === "failed" && (
          <>
            <span className="hint hint--center">読み込みに失敗しました</span>
            <button type="button" className="pod-name__retry" onClick={retry}>
              再試行
            </button>
          </>
        )}
        {state === "ready" && ranking && (
          <>
            <nav className="app-tabs" aria-label="ランキング表示切り替え">
              <button
                type="button"
                className="app-tabs__tab"
                aria-current={view === "all" ? "page" : undefined}
                onClick={() => setView("all")}
              >
                全体
              </button>
              <button
                type="button"
                className="app-tabs__tab"
                aria-current={view === "friends" ? "page" : undefined}
                onClick={() => setView("friends")}
              >
                知り合い
              </button>
            </nav>

            {view === "all" && (
              <>
                <RankingList entries={mergeRanking(ranking)} myId={myId} />
                {ranking.nearby.length === 0 && (
                  <span className="hint">ランキングに未掲載です。Pod設定からオンにできます</span>
                )}
              </>
            )}

            {view === "friends" && (
              <>
                <div className="pod-name">
                  <label htmlFor={nameId} className="field-label">
                    知り合いを追加
                  </label>
                  <input
                    id={nameId}
                    type="text"
                    className="pod-name__input"
                    placeholder="相手の名前"
                    value={friendName}
                    disabled={addStatus === "saving"}
                    onChange={(e) => {
                      setFriendName(e.target.value);
                      setAddStatus("idle");
                      setCandidates(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") submitAddFriend();
                    }}
                  />
                  <button
                    type="button"
                    className="go-button"
                    disabled={addStatus === "saving" || friendName.trim() === ""}
                    onClick={() => submitAddFriend()}
                  >
                    追加
                  </button>
                  {addStatus === "not-found" && <span className="pod-name__status">その名前の人は見つかりませんでした</span>}
                  {addStatus === "failed" && <span className="pod-name__status">追加に失敗しました</span>}
                  {candidates && (
                    <>
                      <span className="pod-name__status">同じ名前の人が複数います。選んでください</span>
                      <div className="warheads">
                        {candidates.map((c) => (
                          <button key={c.id} type="button" className="warhead" onClick={() => submitAddFriend(c.id)}>
                            <span className="warhead__name">{c.nickname}</span>
                            <span className="warhead__effect">ハイスコア {BigInt(c.high_score).toLocaleString()}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                <RankingList entries={ranking.friends} myId={myId} />
                {!ranking.friends.some((f) => f.id !== myId) && (
                  <span className="hint">知り合いがまだいません。チームを組むか、名前を指定して追加できます</span>
                )}
              </>
            )}
          </>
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

function RankingList({ entries, myId }: { entries: RankingEntry[]; myId: number | null }) {
  return (
    <ul className="missions ranking-list">
      {entries.map((e, i) => (
        <Fragment key={e.id}>
          {i > 0 && e.rank - entries[i - 1].rank > 1 && (
            <li className="ranking-gap" aria-hidden="true">
              …
            </li>
          )}
          <li className="mission ranking-row" aria-current={e.id === myId ? "true" : undefined}>
            <span className="ranking-row__rank">{e.rank}</span>
            <span className="mission__text">
              <span className="mission__title">{e.nickname}</span>
            </span>
            <span className="mission__goal">{BigInt(e.high_score).toLocaleString()}</span>
          </li>
        </Fragment>
      ))}
    </ul>
  );
}
