import { Link } from "@tanstack/react-router";

import { TODAY } from "../../data/inventory";
import { AppWindow } from "../app-window";
import { BookingTicket } from "../booking-ticket";
import { DeptChip, Screen, ScreenBar } from "../screen";

/** 謎解き冊子のQRから最初に開く本日の勤務予定(予約確認) */
export function ShiftScreen() {
  return (
    <Screen
      headHeight={290}
      overlap={64}
      head={
        <>
          <ScreenBar />
          <h1 className="screen-title">{TODAY}</h1>
          <DeptChip />
        </>
      }
    >
      <AppWindow title="勤務予定.app">
        <div className="stack intro">
          <span className="intro__title">本日の勤務予定</span>
          <span className="intro__lead">在庫管理部 照合係として、本日のシフトが登録されています。</span>
        </div>
        <BookingTicket />
        <p className="callout">受付でこの画面を見せて、業務マニュアル（冊子）を受け取ってください。</p>
        <Link to="/mistery" className="primary-button primary-button--end">
          端末をひらく ▶
        </Link>
      </AppWindow>
    </Screen>
  );
}
