import { useShootingBooking } from "../../lib/shooting-booking";
import { formatClock, useMyTeam } from "../../lib/team";

/**
 * 発進許可証。シューティングの予約があるチームに、申請の承認後に出す。
 * 受付は予約表とグループ名・予約時刻を照らし合わせるだけでよい。
 */
export function PermitCard({ onClose }: { onClose: () => void }) {
  const team = useMyTeam("mistery");
  const booking = useShootingBooking();
  const group = team.status === "ready" ? team.team.label : "—";
  const time = booking.status === "booked" ? formatClock(booking.at) : "--:--";

  return (
    <div role="dialog" aria-label="発進許可証" className="permit">
      <div className="permit__bar">
        <button type="button" className="permit__close" onClick={onClose}>
          とじる
        </button>
      </div>
      <div className="permit__center">
        <div className="permit__card">
          <div className="permit__head">
            <span className="permit__kicker">LAUNCH PERMIT</span>
            <span className="permit__route">人事部 → 在庫管理部</span>
          </div>
          <div className="permit__body">
            <span className="permit__title">発進許可証</span>
            <div className="permit__grid">
              <span className="permit__key">グループ</span>
              <span className="permit__group">{group}</span>
              <span className="permit__key">予約時刻</span>
              <span className="permit__time">{time}</span>
              <span className="permit__key">航路</span>
              <span className="permit__value">帰還方位14 のデブリ回収</span>
            </div>
            <div className="permit__foot">
              <span className="permit__stamp">許可</span>
              <span className="permit__text">受付でこの画面を見せて、シューティングへ</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
