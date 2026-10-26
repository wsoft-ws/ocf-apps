import { formatClock, formatCountdown, type Team } from "../lib/team";

/** 予約確認(採用通知・本日の勤務予定)のチケット。受付開始前は集合時間の横に「受付前」を出す */
export function BookingTicket({ team, waiting }: { team: Team; waiting: boolean }) {
  return (
    <div className="ticket">
      <span className="ticket__notch ticket__notch--left" />
      <span className="ticket__notch ticket__notch--right" />
      <div className="ticket__top">
        <span className="stack">
          <span className="ticket__label">グループ</span>
          <span className="ticket__group">{team.label}</span>
        </span>
        <span className="ticket__people">{team.people}名</span>
      </div>
      <div className="ticket__rule" />
      <div className="ticket__bottom">
        <span className="stack">
          <span className="ticket__label">集合時間</span>
          <span className="ticket__time-row">
            <span className="ticket__time">{formatClock(team.meetAt)}</span>
            {waiting && <span className="ticket__badge">受付前</span>}
          </span>
        </span>
        <div className="ticket__meta">
          <span>
            人数 <b>{team.people}名</b>
          </span>
          <span className="ticket__issued">発行 {formatClock(team.issuedAt)}</span>
        </div>
      </div>
    </div>
  );
}

/** 受付開始までのカウントダウン(「13:30 から受付できます あと 32:15」) */
export function OpenCountdown({ team, now, verb }: { team: Team; now: Date; verb: "受付" | "開始" }) {
  return (
    <div className="open-countdown" role="timer" aria-live="off">
      <span className="open-countdown__text">
        <ClockIcon />
        {formatClock(team.opensAt)} から{verb}できます
      </span>
      <span className="open-countdown__left">
        <span className="open-countdown__caption">あと</span>
        <span className="open-countdown__value">{formatCountdown(team.opensAt, now)}</span>
      </span>
    </div>
  );
}

export function ClockIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l3 2M9 2h6" />
    </svg>
  );
}

export function TicketIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z" />
      <path d="M14 7v10" strokeDasharray="2 2" />
    </svg>
  );
}
