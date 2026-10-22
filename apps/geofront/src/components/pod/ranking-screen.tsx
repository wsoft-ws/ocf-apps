import { useEffect, useState } from "react";

import { ensureUser, fetchRanking, type Ranking, type RankingEntry } from "../../lib/current-user";
import { AppTabs, AppWindow } from "../app-window";
import { POD_TABS } from "../tabs";
import { DeptChip, Screen, ScreenBar } from "../screen";
import { OrbitDebrisArt } from "./orbit-art";

type LoadState = "loading" | "failed" | "ready";

/** ランキング.app。掲載ユーザーの上位15人と、自分の周囲15人を表示する */
export function RankingScreen() {
  const [myId, setMyId] = useState<number | null>(null);
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [state, setState] = useState<LoadState>("loading");

  function load() {
    setState("loading");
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

  useEffect(load, []);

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
            <button type="button" className="pod-name__retry" onClick={load}>
              再試行
            </button>
          </>
        )}
        {state === "ready" && ranking && (
          <>
            <span className="field-label">上位15人</span>
            <RankingList entries={ranking.top} myId={myId} />

            <span className="field-label">自分の周り</span>
            {ranking.nearby.length > 0 ? (
              <RankingList entries={ranking.nearby} myId={myId} />
            ) : (
              <span className="hint">ランキングに未掲載です。Pod設定からオンにできます</span>
            )}
          </>
        )}
      </AppWindow>
      <AppTabs label="Pod設定" tabs={POD_TABS} />
    </Screen>
  );
}

function RankingList({ entries, myId }: { entries: RankingEntry[]; myId: number | null }) {
  return (
    <ul className="missions ranking-list">
      {entries.map((e) => (
        <li key={e.id} className="mission ranking-row" aria-current={e.id === myId ? "true" : undefined}>
          <span className="ranking-row__rank">{e.rank}</span>
          <span className="mission__text">
            <span className="mission__title">{e.nickname}</span>
          </span>
          <span className="mission__goal">{BigInt(e.high_score).toLocaleString()}</span>
        </li>
      ))}
    </ul>
  );
}
