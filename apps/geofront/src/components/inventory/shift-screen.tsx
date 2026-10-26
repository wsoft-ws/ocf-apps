import { Link } from "@tanstack/react-router";

import { TODAY } from "../../data/inventory";
import { isWaiting, useMyTeam, useNow } from "../../lib/team";
import { AppWindow } from "../app-window";
import { BookingTicket, OpenCountdown } from "../booking-ticket";
import { LockIcon } from "../pod/pod-icon";
import { DeptChip, Screen, ScreenBar } from "../screen";

/** 謎解き冊子のQRから最初に開く本日の勤務予定(予約確認)。集合時間の10分前までは端末をひらけない */
export function ShiftScreen() {
  const teamState = useMyTeam();
  const now = useNow();
  const team = teamState.status === "ready" ? teamState.team : null;
  const waiting = team !== null && isWaiting(team, now);

  return (
    <Screen
      headHeight={256}
      overlap={64}
      crop={34}
      head={
        <>
          <ScreenBar />
          <h1 className="screen-title">{TODAY}</h1>
          <DeptChip />
        </>
      }
    >
      <AppWindow
        title="勤務予定.app"
        footer={
          team && waiting ? (
            <>
              <OpenCountdown team={team} now={now} verb="開始" />
              <span className="primary-button primary-button--locked" aria-disabled="true">
                <LockIcon size={16} color="currentColor" />
                集合時間の10分前から
              </span>
            </>
          ) : (
            <Link to="/mistery" className="primary-button">
              端末をひらく ▶︎
            </Link>
          )
        }
      >
        <div className="stack intro">
          <span className="intro__title">本日の勤務予定</span>
          <span className="intro__lead">
            {waiting
              ? "照合係のシフトが登録されています。端末は集合の10分前から。"
              : "在庫管理部 照合係として、本日のシフトが登録されています。"}
          </span>
        </div>
        {team && <BookingTicket team={team} waiting={waiting} />}
        {teamState.status === "loading" && <span className="hint hint--center">読み込み中…</span>}
        {(teamState.status === "none" || teamState.status === "failed") && (
          <p className="callout">勤務予定が見つかりませんでした。受付で採用通知（求人票のQR）を読み込むと表示されます。</p>
        )}
        {team && <p className="callout">受付でこの画面を見せて、業務マニュアル（冊子）を受け取ってください。</p>}
      </AppWindow>
    </Screen>
  );
}
