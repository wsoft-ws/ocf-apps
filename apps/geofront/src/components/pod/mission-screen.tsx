import { useEffect, useState } from "react";

import { MISSIONS, type MissionIcon } from "../../data/pod";
import { ensureUser, fetchUser } from "../../lib/current-user";
import { AppTabs, AppWindow } from "../app-window";
import { POD_TABS } from "../tabs";
import { DeptChip, Screen, ScreenBar } from "../screen";
import { OrbitDebrisArt } from "./orbit-art";

/** 本日のミッション。達成数は未連携なので空欄、スコアはmantleのハイスコアを表示 */
export function MissionScreen() {
  const [highScore, setHighScore] = useState<bigint | null>(null);

  useEffect(() => {
    void ensureUser()
      .then((user) => fetchUser(user.id))
      .then((user) => setHighScore(user.high_score ? BigInt(user.high_score) : null), () => {});
  }, []);

  return (
    <Screen
      headHeight={230}
      overlap={36}
      art={<OrbitDebrisArt variant="mission" />}
      head={
        <>
          <ScreenBar />
          <div className="screen-row">
            <span className="stack screen-row__main">
              <h1 className="screen-heading">本日のミッション</h1>
              <DeptChip small showDept={false} />
            </span>
            <span className="screen-count">
              0<span className="screen-count__total">/{MISSIONS.length}</span>
            </span>
          </div>
        </>
      }
    >
      <AppWindow title="ミッション.app">
        <div className="score-grid">
          <div className="card score">
            <span className="score__label">スコア</span>
            <span className="score__value">{highScore ? highScore.toLocaleString() : "—"}</span>
          </div>
          <div className="card score">
            <span className="score__label">命中率</span>
            <span className="score__value">—</span>
          </div>
        </div>
        <span className="hint">結果はプレイ後にここへ届きます</span>
        <ul className="missions">
          {MISSIONS.map((m) => (
            <li key={m.id} className="mission">
              <span className="icon-tile" data-tone={m.icon === "asteroid" ? "warm" : m.icon === "team" ? "teal" : undefined}>
                <MissionGlyph icon={m.icon} />
              </span>
              <span className="mission__text">
                <span className="mission__title">{m.title}</span>
                {m.note && <span className="mission__note">{m.note}</span>}
              </span>
              {m.goal && <span className="mission__goal">{m.goal}</span>}
            </li>
          ))}
        </ul>
      </AppWindow>
      <AppTabs label="Pod設定" tabs={POD_TABS} />
    </Screen>
  );
}

function MissionGlyph({ icon }: { icon: MissionIcon }) {
  switch (icon) {
    case "star":
      return (
        <svg width="30" height="30" viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="24" r="18" fill="#2B3550" />
          <polygon points="24,12 27.5,20 36,20.5 29.5,26 31.5,34.5 24,30 16.5,34.5 18.5,26 12,20.5 20.5,20" fill="#F2B79A" />
        </svg>
      );
    case "scope":
      return (
        <svg width="30" height="30" viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="24" r="17" fill="#5B6B93" />
          <circle cx="24" cy="24" r="12" fill="#DDE2EE" />
          <rect x="22.5" y="4" width="3" height="40" fill="#2B3550" />
          <rect x="4" y="22.5" width="40" height="3" fill="#2B3550" />
          <circle cx="24" cy="24" r="4" fill="#F2B79A" />
        </svg>
      );
    case "asteroid":
      return (
        <svg width="30" height="30" viewBox="0 0 48 48" aria-hidden="true">
          <polygon points="10,18 24,10 38,16 40,30 28,40 12,34" fill="#8C9BC0" />
          <circle cx="20" cy="22" r="3" fill="#6476A3" />
          <path d="M24 31 l-5 -5 a3.2 3.2 0 0 1 5 -4 a3.2 3.2 0 0 1 5 4 z" fill="#F2B79A" />
        </svg>
      );
    case "elements":
      return (
        <svg width="30" height="30" viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="13" r="7" fill="#F2B79A" />
          <circle cx="13" cy="32" r="7" fill="#8C9BC0" />
          <circle cx="35" cy="32" r="7" fill="#2B3550" />
        </svg>
      );
    case "team":
      return (
        <svg width="30" height="30" viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="14" cy="18" r="5" fill="#5B6B93" />
          <rect x="7" y="25" width="14" height="13" rx="6" fill="#5B6B93" />
          <circle cx="34" cy="18" r="5" fill="#5B6B93" />
          <rect x="27" y="25" width="14" height="13" rx="6" fill="#5B6B93" />
          <circle cx="24" cy="15" r="6" fill="#2B3550" />
          <rect x="16" y="23" width="16" height="16" rx="7" fill="#2B3550" />
        </svg>
      );
  }
}
