import { Link } from "@tanstack/react-router";

import { isWaiting, useMyTeam, useNow } from "../../lib/team";
import { AppWindow } from "../app-window";
import { BookingTicket, OpenCountdown } from "../booking-ticket";
import { DeptChip, Screen, ScreenBar } from "../screen";

/** 採用通知(予約確認)。Pod設定のヘッダーや受付前カードから開く。集合時間の10分前までは受付前の表示にする */
export function WelcomeScreen() {
  const teamState = useMyTeam("shooting");
  const now = useNow();
  const team = teamState.status === "ready" ? teamState.team : null;
  const waiting = team !== null && isWaiting(team, now);

  return (
    <Screen
      headHeight={250}
      overlap={64}
      crop={40}
      head={
        <>
          <ScreenBar />
          <h1 className="screen-title">採用通知</h1>
          <DeptChip />
        </>
      }
    >
      <AppWindow
        title="採用通知.app"
        footer={
          <>
            {team && waiting && <OpenCountdown team={team} now={now} verb="受付" />}
            <Link to="/blast" className="primary-button">
              {waiting ? "先に Pod設定をする ▶︎" : "業務を開始する ▶︎"}
            </Link>
          </>
        }
      >
        <div className="stack intro">
          <span className="intro__title">採用のお知らせ</span>
          <span className="intro__lead">
            {waiting
              ? "採用が決まりました。受付は集合の10分前から。それまでに設定を済ませておけます。"
              : "人事部より、本日の短期アルバイトの採用が決まりました。集合時間になったら受付へお越しください。"}
          </span>
        </div>
        {team && <BookingTicket team={team} waiting={waiting} />}
        {teamState.status === "loading" && <span className="hint hint--center">読み込み中…</span>}
        {(teamState.status === "none" || teamState.status === "failed") && (
          <p className="callout">採用通知が見つかりませんでした。求人票のQRを読み込み直すか、受付にお申し出ください。</p>
        )}
        {team && <p className="callout">受付でこの画面を見せてください。グループ全員がそろってから、Podの割り当てを行います。</p>}
      </AppWindow>
    </Screen>
  );
}
