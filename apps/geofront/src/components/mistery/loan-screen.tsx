import { Link, Navigate, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { KIND_LINES, LOAN_ITEMS, LOAN_KINDS, type LoanField } from "../../data/mistery";
import {
  editLoan,
  finishLoan,
  submitLoan,
  useMisteryProgress,
  useProgressReady,
} from "../../lib/mistery-progress";
import { refreshShootingBooking, useShootingBooking, useShootingPolling } from "../../lib/shooting-booking";
import { useMyTeam } from "../../lib/team";
import { Message } from "./chat-entries";
import { HintButton, HintSheet } from "./hint-sheet";
import { MisteryScreen } from "./mistery-screen";

/** 0:00からの分 → 「1:00」 */
function clock(minutes: number) {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

/** 時刻の横に出す、ざっくりした時間帯 */
function partOfDay(minutes: number) {
  const h = Math.floor(minutes / 60);
  return h < 5 ? "深夜" : h < 10 ? "朝" : h < 17 ? "昼" : h < 22 ? "夕方〜夜" : "夜";
}

const DAY_MINUTES = 24 * 60;
const STEP = 30;

/**
 * 最終問題：在庫貸出申請書。あの子を帰す作戦を「いつ・どこで・何を・どうする」にまとめる。
 * まちがえたときは、どの欄が違うかだけを教える(区分のときだけ部長がひとこと返す)。
 */
export function LoanScreen() {
  const progress = useMisteryProgress();
  const ready = useProgressReady();
  const navigate = useNavigate();
  const booking = useShootingBooking();
  const team = useMyTeam("mistery");
  const [hintsOpen, setHintsOpen] = useState(false);
  const { loan, approved } = progress;
  const errors = new Set<LoanField>(progress.loanErrors ?? []);
  const applicant = team.status === "ready" ? `在庫管理部 新人（${team.team.label}）` : "在庫管理部 新人";
  const bossLine = errors.has("kind") && loan.kind ? KIND_LINES[loan.kind as keyof typeof KIND_LINES] : undefined;
  // 予約の有無が「あり」か「なし」と確かめられるまでは提出を待つ。取得に失敗したのを
  // 「なし」として扱うと、予約があるチームが発進許可証のない分岐へ進んで戻れなくなるため
  const bookingKnown =
    booking.status === "booked" || booking.status === "none" || progress.bookingOverride !== null;
  const lookupFailed = approved && !bookingKnown && booking.status === "failed";
  // 取得に失敗している間は、承認後に自動で取り直し続ける
  useShootingPolling(lookupFailed);

  // 申請書は真相のあと(段階5)だけ書ける。提出後はチャットにもどす
  if (ready && progress.stage !== 5) return <Navigate to="/mistery" replace />;

  function next() {
    if (!approved) return submitLoan();
    if (!bookingKnown) {
      if (booking.status === "failed") void refreshShootingBooking();
      return;
    }
    finishLoan(booking.status === "booked");
    void navigate({ to: "/mistery" });
  }

  const field = (name: LoanField) => ({ className: "loan__field", "data-error": errors.has(name) });
  const error = (name: LoanField) =>
    errors.has(name) && <span className="loan__error">この欄がちがうみたい</span>;

  return (
    <MisteryScreen
      heading="貸出申請"
      title="在庫貸出申請.app"
      tab="chat"
      flush
      overlay={hintsOpen && <HintSheet onClose={() => setHintsOpen(false)} />}
      footer={
        <button type="button" className="mistery-button mistery-button--wide mistery-button--tall" onClick={next} aria-disabled={approved && !bookingKnown && !lookupFailed}>
          {!approved ? "申請する" : bookingKnown ? "チャットにもどる" : lookupFailed ? "もう一度確かめる" : "予約を確認中…"}
        </button>
      }
    >
      <div className="mistery-body loan">
        <div className="loan__bar">
          <Link to="/mistery" className="pill-back pill-back--small">
            ‹ チャット
          </Link>
          <HintButton onClick={() => setHintsOpen(true)} />
        </div>
        <fieldset className="loan__sheet" disabled={approved} aria-label="在庫貸出申請書">
          <div className="loan__head">
            <span className="loan__title">在庫貸出申請書</span>
            <span className="loan__code">INV-LOAN</span>
          </div>
          <div className="loan__meta">
            <span className="loan__meta-row">
              <span className="loan__meta-key">貸出先</span>
              <b>回収隕石の乗員</b>
            </span>
            <span className="loan__meta-row">
              <span className="loan__meta-key">申請者</span>
              <b>{applicant}</b>
            </span>
          </div>
          <div {...field("time")}>
            <span className="loan__label">
              いつ　<span className="loan__label-sub">受け渡し日時</span>
            </span>
            <div className="loan__time">
              <button
                type="button"
                className="loan__step"
                aria-label="30分早く"
                onClick={() => editLoan({ time: (loan.time + DAY_MINUTES - STEP) % DAY_MINUTES })}
              >
                −
              </button>
              <span className="loan__clock" aria-live="polite">
                <span className="loan__clock-part">{partOfDay(loan.time)}</span>
                <span className="loan__clock-time">{clock(loan.time)}</span>
              </span>
              <button
                type="button"
                className="loan__step"
                aria-label="30分遅く"
                onClick={() => editLoan({ time: (loan.time + STEP) % DAY_MINUTES })}
              >
                ＋
              </button>
            </div>
            {error("time")}
          </div>
          <label {...field("room")}>
            <span className="loan__label">
              どこで　<span className="loan__label-sub">受け渡し場所（部屋番号）</span>
            </span>
            <input
              className="dock__input"
              value={loan.room}
              onChange={(e) => editLoan({ room: e.target.value })}
              placeholder="S___"
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />
            {error("room")}
          </label>
          <div {...field("item")}>
            <span className="loan__label" id="loan-item">
              何を　<span className="loan__label-sub">品目（台帳から選ぶ）</span>
            </span>
            <div className="loan__options" role="group" aria-labelledby="loan-item">
              {LOAN_ITEMS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className="loan__option"
                  aria-pressed={loan.item === item}
                  onClick={() => editLoan({ item })}
                >
                  {item}
                </button>
              ))}
            </div>
            {error("item")}
          </div>
          <div {...field("kind")}>
            <span className="loan__label" id="loan-kind">
              どうする　<span className="loan__label-sub">区分</span>
            </span>
            <div className="loan__options loan__options--kinds" role="group" aria-labelledby="loan-kind">
              {LOAN_KINDS.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className="loan__option loan__option--kind"
                  aria-pressed={loan.kind === kind}
                  onClick={() => editLoan({ kind })}
                >
                  {kind}
                </button>
              ))}
            </div>
            {error("kind")}
          </div>
        </fieldset>
        {approved && (
          <div className="approval">
            <span className="approval__stamp">
              承認<span className="approval__name">岩田</span>
            </span>
            <span className="stack">
              <span className="approval__title">申請が承認されました</span>
              <span className="approval__sub">ゴールデンレコード（複製）→ 回収隕石の乗員</span>
            </span>
          </div>
        )}
        {bossLine && (
          <div className="message loan__boss">
            <Message person="iwata" text={bossLine} />
          </div>
        )}
        <span role="status" className="loan__status">
          {!approved && errors.size > 0
            ? "ちがう欄があるみたい（赤い欄）。記録をもう一度見てみよう"
            : lookupFailed
              ? "シューティングの予約を確かめられませんでした。通信を確認して、もう一度押してね"
              : ""}
        </span>
      </div>
    </MisteryScreen>
  );
}
