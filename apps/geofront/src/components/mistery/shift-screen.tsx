import { Navigate, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";

import {
  ensureUser,
  ReservationNotFoundError,
  ReservationTypeMismatchError,
  joinMisteryReservation,
} from "../../lib/current-user";
import { isStarted, startWork, useMisteryProgress } from "../../lib/mistery-progress";
import { useShootingBooking } from "../../lib/shooting-booking";
import { formatClock, isWaiting, useMyTeam, useNow } from "../../lib/team";
import { ArrivalNotice } from "./chat-entries";
import { ItemIcon } from "./item-icons";
import { MisteryScreen } from "./mistery-screen";

/** 「12分」「1時間5分」 */
function formatWait(until: Date, now: Date) {
  const mins = Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 60000));
  return mins >= 60 ? `${Math.floor(mins / 60)}時間${mins % 60}分` : `${mins}分`;
}

/**
 * ミステリー側で最初に開く勤務予定。まだ紐付いていない端末では予約番号の入力を求める。
 * 集合時間の10分前までは業務を開始できない。
 */
export function ShiftScreen() {
  const [refreshKey, setRefreshKey] = useState(0);
  const [joined, setJoined] = useState(false);
  const teamState = useMyTeam("mistery", refreshKey);
  const now = useNow();
  const navigate = useNavigate();
  const [checking, setChecking] = useState(false);
  const progress = useMisteryProgress();
  const booking = useShootingBooking();
  const team = teamState.status === "ready" ? teamState.team : null;
  const waiting = team !== null && isWaiting(team, now);

  // チームの他端末が業務を開始すると、同期でこの端末のstartedAtも入るので
  // 待機画面に留まらず追従する(このスクリーン自体は進行を表示しないため)。
  if (isStarted(progress)) return <Navigate to="/mistery" replace />;

  return (
    <MisteryScreen
      heading="勤務予定"
      title="勤務予定.app"
      flush
      footer={
        <button
          type="button"
          className="mistery-button mistery-button--wide mistery-button--tall"
          aria-disabled={waiting}
          onClick={() => !waiting && setChecking(true)}
        >
          {waiting ? "集合時間になると押せます" : "業務を開始する"}
        </button>
      }
      overlay={
        checking && (
          <BelongingsCheck
            onCancel={() => setChecking(false)}
            onConfirm={() => {
              startWork();
              void navigate({ to: "/mistery" });
            }}
          />
        )
      }
    >
      <div className="mistery-body mistery-body--shift">
      {team && (
        <div className="staff-card">
          <div className="staff-card__head">
            <span className="staff-card__brand">OCF STAFF · INV</span>
            <span className="staff-card__dept">在庫管理部 新人</span>
          </div>
          <div className="staff-card__grid">
            <span className="staff-card__key">グループ</span>
            <span className="staff-card__value">{team.label}</span>
            <span className="staff-card__key">集合時間</span>
            <span className="staff-card__time">{formatClock(team.meetAt)}</span>
            <span className="staff-card__key">人数</span>
            <span className="staff-card__value">{team.people}名</span>
            <span className="staff-card__key">勤務地</span>
            <span className="staff-card__place">SITE-24 "SAGITTARIUS" 3F</span>
            <span className="staff-card__key">シューティング</span>
            <span className="staff-card__value staff-card__value--shooting">
              {booking.status === "booked"
                ? `${formatClock(booking.at)} 予約あり`
                : booking.status === "loading"
                  ? "確認中…"
                  : "予約なし"}
            </span>
          </div>
        </div>
      )}
      {(teamState.status === "loading" || (joined && teamState.status !== "ready")) && (
        <span className="hint hint--center">読み込み中…</span>
      )}
      {!joined && (teamState.status === "none" || teamState.status === "failed") && (
        <JoinReservationForm
          onJoined={() => {
            setJoined(true);
            setRefreshKey((k) => k + 1);
          }}
        />
      )}
      {team && waiting ? (
        <div className="shift-wait" role="timer" aria-live="off">
          <span className="shift-wait__caption">集合時間まで</span>
          <span className="shift-wait__left">{formatWait(team.opensAt, now)}</span>
          <span className="shift-wait__text">
            時間になったら、このボタンが押せるようになります。
            <br />
            受付の前で待っていてね。
          </span>
        </div>
      ) : (
        teamState.status !== "loading" && <ArrivalNotice large />
      )}
      </div>
    </MisteryScreen>
  );
}

type JoinError = "not-found" | "wrong-type" | "failed" | null;

/** 勤務予定がまだ紐付いていない端末で、受付で伝えられた予約番号を入力してもらう */
function JoinReservationForm({ onJoined }: { onJoined: () => void }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<JoinError>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const id = Number(value.replace(/\D/g, ""));
    if (!id) return;
    setBusy(true);
    setError(null);
    void ensureUser()
      .then((user) => joinMisteryReservation(id, user.id))
      .then(onJoined, (err: unknown) => {
        setError(
          err instanceof ReservationNotFoundError
            ? "not-found"
            : err instanceof ReservationTypeMismatchError
              ? "wrong-type"
              : "failed",
        );
      })
      .finally(() => setBusy(false));
  }

  return (
    <form className="dock" onSubmit={submit}>
      <p className="callout">受付で伝えられた予約番号を入力してください。</p>
      <div className="dock__row">
        <input
          aria-label="予約番号"
          className="dock__input"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          placeholder="例：G-003"
          inputMode="numeric"
          autoComplete="off"
          disabled={busy}
        />
        <button type="submit" className="mistery-button dock__send" disabled={busy}>
          確認する
        </button>
      </div>
      <span role="status" className="dock__feedback">
        {error === "not-found" && "その予約番号は見つかりませんでした"}
        {error === "wrong-type" && "それはミステリーの予約番号ではありません"}
        {error === "failed" && "通信に失敗しました。もう一度お試しください"}
      </span>
    </form>
  );
}

const ITEMS = [1, 2, 3, 4, 5] as const;

/** 業務を開始する前の持ち物チェック.app */
function BelongingsCheck({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="dialog-layer">
      <div role="dialog" aria-label="持ち物チェック" className="app-window dialog">
        <div className="app-window__titlebar">
          <span className="app-window__rule" />
          <h2 className="app-window__title">持ち物チェック.app</h2>
          <span className="app-window__rule" />
        </div>
        <div className="check">
          <span className="check__title">クリアファイル、手元にある？</span>
          <div className="check__items">
            {ITEMS.map((no) => (
              <span key={no} className="check__item">
                <span className="check__icon">
                  <ItemIcon no={no} size={34} />
                </span>
                <span className="check__no">No.{no}</span>
              </span>
            ))}
          </div>
          <span className="check__text">受付で受け取ったクリアファイル（遺留品 No.1〜5）を手元に用意してください。</span>
          <div className="check__actions">
            <button type="button" className="check__cancel" onClick={onCancel}>
              まだ
            </button>
            <button type="button" className="mistery-button check__ok" onClick={onConfirm}>
              そろった、はじめる
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
