import { Link } from "@tanstack/react-router";

import { AppWindow } from "../app-window";
import { BookingTicket } from "../booking-ticket";
import { DeptChip, Screen, ScreenBar } from "../screen";

/** 求人票のQRから最初に開く採用通知(予約確認) */
export function WelcomeScreen() {
  return (
    <Screen
      headHeight={290}
      overlap={64}
      head={
        <>
          <ScreenBar />
          <h1 className="screen-title">Welcome</h1>
          <DeptChip />
        </>
      }
    >
      <AppWindow title="採用通知.app">
        <div className="stack intro">
          <span className="intro__title">採用のお知らせ</span>
          <span className="intro__lead">
            人事部より、本日の短期アルバイトの採用が決まりました。集合時間になったら受付へお越しください。
          </span>
        </div>
        <BookingTicket />
        <p className="callout">受付でこの画面を見せてください。グループ全員がそろってから、Podの割り当てを行います。</p>
        <Link to="/blast" className="primary-button primary-button--end">
          業務を開始する ▶
        </Link>
      </AppWindow>
    </Screen>
  );
}
