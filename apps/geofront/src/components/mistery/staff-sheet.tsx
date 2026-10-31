import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import {
  enterCorrectAnswer,
  isStarted,
  jumpToStage,
  resetProgress,
  setBookingOverride,
  stateLabel,
  useMisteryProgress,
} from "../../lib/mistery-progress";
import { useShootingBooking } from "../../lib/shooting-booking";
import { formatClock } from "../../lib/team";

const PIN = "2424";
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "←"];
const JUMPS = ["① 保管場所", "② 地図", "③ メモ", "④ 傷", "⑤ 方角", "申請書", "発進前", "書き置き"];

/** スタッフモード。PINのあと、段階ジャンプ・正解を入力・リセットができる */
export function StaffSheet({ onClose }: { onClose: () => void }) {
  const [unlocked, setUnlocked] = useState(false);

  return (
    <div className="sheet-layer sheet-layer--staff">
      <div role="dialog" aria-label="スタッフモード" className="sheet">
        <div className="sheet__head sheet__head--dark">
          <span className="sheet__title">スタッフモード</span>
          <button type="button" className="sheet__close sheet__close--dark" onClick={onClose}>
            閉じる
          </button>
        </div>
        {unlocked ? <StaffActions onClose={onClose} /> : <PinPad onUnlock={() => setUnlocked(true)} />}
      </div>
    </div>
  );
}

function PinPad({ onUnlock }: { onUnlock: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);

  function press(key: string) {
    let next = pin;
    if (key === "C") next = "";
    else if (key === "←") next = pin.slice(0, -1);
    else if (pin.length < 4) next = pin + key;
    if (next.length === 4) {
      if (next === PIN) return onUnlock();
      setPin("");
      setError(true);
      return;
    }
    setPin(next);
    setError(false);
  }

  return (
    <div className="pin">
      <span className="pin__lead">4桁のPINを入れてください</span>
      <div className="pin__dots" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="pin__dot" data-filled={i < pin.length} />
        ))}
      </div>
      <span role="status" className="pin__error" data-shown={error}>
        PINがちがいます
      </span>
      <div className="pin__keys">
        {KEYS.map((key) => (
          <button key={key} type="button" className="pin__key" onClick={() => press(key)}>
            {key}
          </button>
        ))}
      </div>
    </div>
  );
}

function StaffActions({ onClose }: { onClose: () => void }) {
  const progress = useMisteryProgress();
  const navigate = useNavigate();
  const booking = useShootingBooking();
  const [resetArmed, setResetArmed] = useState(false);
  const hasBooking = booking.status === "booked";
  const booked = progress.bookingOverride ?? hasBooking;

  function jump(stage: number) {
    jumpToStage(stage, hasBooking);
    onClose();
    void navigate({ to: stage === 5 ? "/mistery/loan" : "/mistery" });
  }

  function answer() {
    const before = progress;
    const known = booking.status === "booked" || booking.status === "none" || before.bookingOverride !== null;
    enterCorrectAnswer(booking.status === "booked" ? true : booking.status === "none" ? false : null);
    onClose();
    // 申請書の上で押したら、提出してチャットへもどる(予約の有無がわからなければ承認だけして申請書に残る)
    if (!isStarted(before) || (before.stage === 5 && known)) void navigate({ to: "/mistery" });
  }

  function reset() {
    if (!resetArmed) return setResetArmed(true);
    resetProgress();
    onClose();
    void navigate({ to: "/mistery/shift" });
  }

  return (
    <div className="staff">
      <span className="staff__state">
        いまの状態：{stateLabel(progress)}　／　シューティング{" "}
        {booked ? `${booking.status === "booked" ? formatClock(booking.at) : ""} 予約あり` : "予約なし"}
      </span>
      <span className="staff__label">段階へジャンプ</span>
      <div className="staff__jumps">
        {JUMPS.map((label, i) => (
          <button
            key={label}
            type="button"
            className="staff__jump"
            aria-pressed={isStarted(progress) && progress.stage === i}
            onClick={() => jump(i)}
          >
            {label}
          </button>
        ))}
      </div>
      <button type="button" className="staff__toggle" onClick={() => setBookingOverride(!booked)}>
        {booked ? "シューティング予約：あり → なしにする" : "シューティング予約：なし → ありにする"}
      </button>
      <div className="staff__actions">
        <button type="button" className="mistery-button staff__action" onClick={answer}>
          正解を入力
        </button>
        <button type="button" className="staff__reset" onClick={reset}>
          {resetArmed ? "もう一度押すと消えます" : "リセット"}
        </button>
      </div>
    </div>
  );
}
