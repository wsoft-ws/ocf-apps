import { Link, Navigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type CSSProperties } from "react";

import { NIGHT_ROOMS, QUESTIONS, RECORDS, TRUTH, UNBOOKED_GUIDE } from "../../data/mistery";
import {
  chatLog,
  chooseDay,
  clearStats,
  hasDock,
  hasHints,
  isStarted,
  questionOf,
  submitAnswer,
  useMisteryProgress,
  useProgressReady,
  type AnswerResult,
  type ChatEntry,
  type Progress,
} from "../../lib/mistery-progress";
import { useGroupSize } from "../../lib/team";
import { FormIcon, PodBadge, SceneArt } from "./chat-art";
import { ArrivalNotice, Message } from "./chat-entries";
import { HintButton, HintSheet } from "./hint-sheet";
import { PostDrawing } from "./item-icons";
import { MisteryScreen } from "./mistery-screen";
import { PermitCard } from "./permit-card";
import { PhotoViewer, ZoomableArt } from "./photo-viewer";

type Overlay = "hints" | "permit" | "post" | null;

/** 謎解き側のホーム。物語のチャットと、答えを入れる回答ドック */
export function ChatScreen() {
  const progress = useMisteryProgress();
  const ready = useProgressReady();
  const people = useGroupSize();
  const [overlay, setOverlay] = useState<Overlay>(null);
  const close = () => setOverlay(null);

  if (ready && !isStarted(progress)) return <Navigate to="/mistery/shift" replace />;

  return (
    <MisteryScreen
      heading="チャット"
      title="在庫管理部グループ"
      tab="chat"
      flush
      overlay={
        overlay === "hints" ? (
          <HintSheet onClose={close} />
        ) : overlay === "permit" ? (
          <PermitCard onClose={close} />
        ) : overlay === "post" ? (
          <PhotoViewer item="post" people={people} onClose={close} />
        ) : null
      }
    >
      <ChatLog people={people} onOpen={setOverlay} />
      {hasDock(progress) && <AnswerDock onHints={() => setOverlay("hints")} onCorrect={close} />}
    </MisteryScreen>
  );
}

function ChatLog({ people, onOpen }: { people: number; onOpen: (overlay: Overlay) => void }) {
  const progress = useMisteryProgress();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [newBelow, setNewBelow] = useState(false);
  const log = chatLog(progress);
  const { unreadAt } = progress;
  const atStart = progress.stage === 0;
  const newCount = unreadAt >= 0 ? log.slice(unreadAt).filter((e) => e.kind === "message").length : 0;

  function divider() {
    return scrollRef.current?.querySelector<HTMLElement>("[data-unread]") ?? null;
  }

  function jumpToUnread() {
    const scroll = scrollRef.current;
    const d = divider();
    if (!scroll || !d) return;
    scroll.scrollBy({ top: d.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 8, behavior: "smooth" });
    setNewBelow(false);
  }

  // 新着が届いたら「ここから新着」まで送る。業務を開始した直後(最初のチャット)だけは、
  // 着任のお知らせから読めるよう先頭を見せる
  useEffect(() => {
    if (unreadAt < 0) return;
    // .chat__scrollは下から積む(column-reverse)ので、先頭は負の方向のいちばん奥
    const toTop = () => scrollRef.current?.scrollTo({ top: -scrollRef.current.scrollHeight });
    const timer = window.setTimeout(atStart ? toTop : jumpToUnread, 80);
    return () => window.clearTimeout(timer);
  }, [unreadAt, atStart]);

  function checkBelow() {
    const scroll = scrollRef.current;
    const d = divider();
    setNewBelow(!!scroll && !!d && d.getBoundingClientRect().top > scroll.getBoundingClientRect().bottom - 24);
  }

  return (
    <div className="chat">
      <div ref={scrollRef} className="chat__scroll" onScroll={checkBelow}>
        <div className="chat__log">
          {log.map((entry, i) => {
            const isNew = unreadAt >= 0 && i >= unreadAt;
            const style = isNew ? ({ animationDelay: `${(0.15 + (i - unreadAt) * 0.35).toFixed(2)}s` } as CSSProperties) : undefined;
            return (
              <ChatRow
                key={i}
                entry={entry}
                divider={i === unreadAt}
                className={isNew ? "is-new" : undefined}
                style={style}
                progress={progress}
                people={people}
                onOpen={onOpen}
              />
            );
          })}
        </div>
      </div>
      {unreadAt >= 0 && newBelow && (
        <button type="button" className="chat__jump" onClick={jumpToUnread}>
          新着メッセージ
          {newCount > 0 && <span className="chat__jump-count">{newCount}</span>}↓
        </button>
      )}
    </div>
  );
}

function ChatRow({
  entry,
  divider,
  className,
  style,
  progress,
  people,
  onOpen,
}: {
  entry: ChatEntry;
  divider: boolean;
  className?: string;
  style?: CSSProperties;
  progress: Progress;
  people: number;
  onOpen: (overlay: Overlay) => void;
}) {
  const row = (() => {
    switch (entry.kind) {
      case "intro":
        return <ArrivalNotice />;
      case "message":
        return (
          <div className={cx("message", className)} style={style}>
            <Message person={entry.person} text={entry.text} />
          </div>
        );
      case "mine":
        return (
          <div className={cx("mine", className)} style={style}>
            <span className="mine__who">あなた</span>
            <p className="mine__text">{entry.text}</p>
          </div>
        );
      case "record":
        return (
          <Link
            to="/mistery/records/$record"
            params={{ record: entry.record }}
            className={cx("record-pill", className)}
            style={style}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 6h6l2 2h8v11H4z" />
            </svg>
            記録が開いた：{RECORDS[entry.record].title}
            <span className="record-pill__arrow">›</span>
          </Link>
        );
      case "truth":
        return (
          <div className={cx("truth", className)} style={style}>
            <span className="truth__label">TRUTH · 真相</span>
            <p className="truth__text">{TRUTH}</p>
          </div>
        );
      case "notice":
        return (
          <div className={cx("notice", className)} data-alarm={entry.alarm} style={style} role={entry.alarm ? "alert" : undefined}>
            <span className="notice__tag">{entry.tag}</span>
            <span className="notice__text">{entry.text}</span>
          </div>
        );
      case "scene":
        return (
          <div className={cx("scene", className)} style={style}>
            <SceneArt scene={entry.scene} />
            <span className="scene__text">{entry.text}</span>
          </div>
        );
      case "form":
        return (
          <Link to="/mistery/loan" className={cx("chat-card chat-card--form", className)} style={style}>
            <span className="chat-card__icon">
              <FormIcon />
            </span>
            <span className="chat-card__main">
              <span className="chat-card__title">在庫貸出申請書</span>
              <span className="chat-card__sub">{progress.approved ? "承認されました" : "いつ・どこで・何を・どうする"}</span>
            </span>
            <span className="chat-card__go">{progress.approved ? "ひらく ›" : "書く ›"}</span>
          </Link>
        );
      case "permit":
        return (
          <button type="button" className={cx("chat-card chat-card--permit", className)} style={style} onClick={() => onOpen("permit")}>
            <span className="chat-card__icon">
              <PodBadge />
            </span>
            <span className="chat-card__main">
              <span className="chat-card__title">発進許可証</span>
              <span className="chat-card__sub">受付で見せて、シューティングへ</span>
            </span>
            <span className="chat-card__go">ひらく ›</span>
          </button>
        );
      case "post":
        return (
          <div className={cx("post-photo post-photo--chat", className)} style={style}>
            <ZoomableArt label="書き置きを拡大" onOpen={() => onOpen("post")}>
              <PostDrawing people={people} />
            </ZoomableArt>
          </div>
        );
      case "done":
        return (
          <div className={cx("done-card", className)} style={style}>
            <span className="done-card__kicker">MISSION CLEAR</span>
            <span className="done-card__title">業務完了。おつかれさま！</span>
            <span className="done-card__stats">{clearStats(progress)}</span>
            <span className="done-card__text">受付でこの画面を見せると、書き置きと同じ絵柄のハガキをもらえるよ。</span>
            {!progress.booked && <span className="done-card__guide">{UNBOOKED_GUIDE}</span>}
          </div>
        );
    }
  })();

  return (
    <>
      {divider && (
        <div data-unread className="chat__divider">
          ここから新着
        </div>
      )}
      {row}
    </>
  );
}

function cx(...names: (string | undefined)[]) {
  return names.filter(Boolean).join(" ");
}

const FEEDBACK: Partial<Record<AnswerResult, string>> = {
  wrong: "ちがうみたい。もう一度読んでみよう",
  duplicate: "その曜日はもう見つけてるよ。ほかの曜日を選ぼう",
};

function AnswerDock({ onHints, onCorrect }: { onHints: () => void; onCorrect: () => void }) {
  const progress = useMisteryProgress();
  const [value, setValue] = useState("");
  const [feedback, setFeedback] = useState<AnswerResult | null>(null);
  const { stage } = progress;

  return (
    <form
      className="dock"
      onSubmit={(e) => {
        e.preventDefault();
        const result = submitAnswer(value);
        if (result === "correct" || result === "s508") {
          setValue("");
          setFeedback(null);
          onCorrect();
        } else if (result !== "empty") setFeedback(result);
      }}
    >
      <div className="dock__head">
        <span className="dock__question">{questionOf(stage, progress.day)}</span>
        {hasHints(stage) && <HintButton onClick={onHints} />}
      </div>
      {stage === 1 && (
        <div className="dock__rooms" role="group" aria-label="曜日の回答枠">
          {NIGHT_ROOMS.map(({ day, label, room }) => {
            const found = progress.found.includes(room);
            return (
              <button
                key={day}
                type="button"
                className="dock__room"
                data-found={found}
                aria-pressed={progress.day === day}
                onClick={() => {
                  chooseDay(day);
                  setValue("");
                  setFeedback(null);
                }}
              >
                <span className="dock__day">{label}</span>
                <span className="dock__room-no">{found ? room : "？"}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="dock__row">
        <input
          aria-label="答え"
          className="dock__input"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setFeedback(null);
          }}
          placeholder={stage === 1 ? "S___" : (QUESTIONS[stage]?.placeholder ?? "")}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
        />
        <button type="submit" className="mistery-button dock__send">
          送信
        </button>
      </div>
      <span role="status" className="dock__feedback">
        {(feedback && FEEDBACK[feedback]) ?? ""}
      </span>
    </form>
  );
}
