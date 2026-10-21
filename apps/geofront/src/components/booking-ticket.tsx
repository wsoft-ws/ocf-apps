import { BOOKING } from "../data/booking";

/** 予約確認(採用通知・本日の勤務予定)のチケット。QRから最初に開く画面で使う */
export function BookingTicket() {
  return (
    <div className="ticket">
      <span className="ticket__notch ticket__notch--left" />
      <span className="ticket__notch ticket__notch--right" />
      <div className="ticket__top">
        <span className="stack">
          <span className="ticket__label">グループ</span>
          <span className="ticket__group">{BOOKING.group}</span>
        </span>
        <span className="ticket__people">{BOOKING.people}名</span>
      </div>
      <div className="ticket__rule" />
      <div className="ticket__bottom">
        <span className="stack">
          <span className="ticket__label">集合時間</span>
          <span className="ticket__time">{BOOKING.meetAt}</span>
        </span>
        <div className="ticket__meta">
          <span>
            人数 <b>{BOOKING.people}名</b>
          </span>
          <span className="ticket__issued">発行 {BOOKING.issuedAt}</span>
        </div>
      </div>
    </div>
  );
}
