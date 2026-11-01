import { Navigate, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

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

/** 新人IDカードのQRから最初に開く勤務予定。集合時間の10分前までは業務を開始できない */
export function ShiftScreen() {
  const teamState = useMyTeam("mistery");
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
      {teamState.status === "loading" && <span className="hint hint--center">読み込み中…</span>}
      {(teamState.status === "none" || teamState.status === "failed") && (
        <p className="callout">勤務予定が見つかりませんでした。受付で採用通知（求人票のQR）を読み込むと表示されます。</p>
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

/** 受付で渡すクリアファイルの中身。番号が印刷されていない物(凧糸など)もあるので名前で確かめる */
const ITEMS = [
  { no: 1, name: "館内図" },
  { no: 2, name: "凧糸 2本" },
  { no: 3, name: "隕石分析レポート" },
  { no: 4, name: "透明フィルム1（宇宙人のメモ）" },
  { no: 5, name: "透明フィルム2（写しA・B・C）" },
] as const;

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
            {ITEMS.map(({ no, name }) => (
              <span key={no} className="check__item">
                <span className="check__icon">
                  <ItemIcon no={no} size={30} />
                </span>
                <span className="check__name">{name}</span>
                <span className="check__no">No.{no}</span>
              </span>
            ))}
          </div>
          <span className="check__text">受付で受け取ったクリアファイルに、この5つが入っているか確かめてください。</span>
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
