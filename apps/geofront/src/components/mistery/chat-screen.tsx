import { Link, Navigate, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type CSSProperties } from "react";

import { NIGHT_ROOMS, QUESTIONS, RECORDS, TRUTH } from "../../data/mistery";
import {
  addNote,
  chatLog,
  isSolved,
  isStarted,
  submitAnswer,
  useMisteryProgress,
  useProgressReady,
  type ChatEntry,
} from "../../lib/mistery-progress";
import { ArrivalNotice, Message } from "./chat-entries";
import { HintButton, HintSheet } from "./hint-sheet";
import { MisteryScreen } from "./mistery-screen";

/** 謎解き側のホーム。物語のチャットと、答えを入れる回答ドック */
export function ChatScreen() {
  const progress = useMisteryProgress();
  const ready = useProgressReady();
  const [hintsOpen, setHintsOpen] = useState(false);

  if (ready && !isStarted(progress)) return <Navigate to="/mistery/shift" replace />;

  return (
    <MisteryScreen
      heading="チャット"
      title="在庫管理部グループ"
      tab="chat"
      flush
      overlay={hintsOpen && <HintSheet onClose={() => setHintsOpen(false)} />}
    >
      <ChatLog />
      {!isSolved(progress) && <AnswerDock onHints={() => setHintsOpen(true)} onCorrect={() => setHintsOpen(false)} />}
    </MisteryScreen>
  );
}

function ChatLog() {
  const progress = useMisteryProgress();
  const navigate = useNavigate();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [newBelow, setNewBelow] = useState(false);
  const log = chatLog(progress);
  const { unreadAt } = progress;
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

  // 新着が届いたら「ここから新着」まで送る
  useEffect(() => {
    if (unreadAt < 0) return;
    const timer = window.setTimeout(jumpToUnread, 80);
    return () => window.clearTimeout(timer);
  }, [unreadAt]);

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
                noteAdded={progress.noteAdded}
                onGo={() => {
                  addNote();
                  void navigate({ to: "/mistery/quarantine" });
                }}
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
  noteAdded,
  onGo,
}: {
  entry: ChatEntry;
  divider: boolean;
  className?: string;
  style?: CSSProperties;
  noteAdded: boolean;
  onGo: () => void;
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
      case "go":
        return (
          <button type="button" className={cx("mistery-button chat__go", className)} style={style} onClick={onGo}>
            {noteAdded ? "検疫室にもどる ▶︎" : "検疫室へ向かう ▶︎"}
          </button>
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

function AnswerDock({ onHints, onCorrect }: { onHints: () => void; onCorrect: () => void }) {
  const progress = useMisteryProgress();
  const [value, setValue] = useState("");
  const [feedback, setFeedback] = useState<"wrong" | "duplicate" | null>(null);
  const question = QUESTIONS[Math.min(progress.stage, 4)];

  return (
    <form
      className="dock"
      onSubmit={(e) => {
        e.preventDefault();
        const result = submitAnswer(value);
        if (result === "correct") {
          setValue("");
          setFeedback(null);
          onCorrect();
        } else if (result !== "empty") setFeedback(result);
      }}
    >
      <div className="dock__head">
        <span className="dock__question">{question.text}</span>
        <HintButton onClick={onHints} />
      </div>
      {progress.stage === 1 && (
        <div className="dock__rooms">
          {NIGHT_ROOMS.map(({ day, room }) => {
            const found = progress.found.includes(room);
            return (
              <span key={room} className="dock__room" data-found={found}>
                <span className="dock__day">{day}</span>
                <span className="dock__room-no">{found ? room : "？"}</span>
              </span>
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
          placeholder={question.placeholder}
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
        {feedback === "duplicate"
          ? "その部屋はもう見つけてるよ。ほかの曜日を探そう"
          : feedback === "wrong"
            ? "ちがうみたい。もう一度読んでみよう"
            : ""}
      </span>
    </form>
  );
}
