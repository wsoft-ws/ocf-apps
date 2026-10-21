import { useEffect, useRef, useState } from "react";

import { HIVE_MESSAGES } from "../../data/inventory";
import { AppTabs, AppWindow } from "../app-window";
import { INVENTORY_TABS } from "../tabs";
import { Screen, ScreenBar } from "../screen";
import { BreakRoomArt } from "./ground-art";
import { HiveAvatar } from "./hive-avatar";

const MESSAGE_INTERVAL_MS = 1800;

/** 同僚4人の証言が1件ずつ届くチャット */
export function HiveScreen() {
  const [count, setCount] = useState(1);
  const latestRef = useRef<HTMLLIElement>(null);

  // 新しい発言が届いたら見える位置までスクロールする
  useEffect(() => {
    if (count > 1) latestRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [count]);

  useEffect(() => {
    if (count >= HIVE_MESSAGES.length) return;
    // 動きを減らす設定なら待たずに全件出す
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setCount((c) => c + 1), reduced ? 0 : MESSAGE_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [count]);

  const next = HIVE_MESSAGES[count];

  return (
    <Screen
      headHeight={210}
      overlap={30}
      art={<BreakRoomArt />}
      head={
        <>
          <ScreenBar />
          <h1 className="screen-heading">Hive · コーヒー仲間</h1>
          <span className="screen-aside">（ナビスはなんでいるんだ？）</span>
        </>
      }
    >
      <AppWindow
        title="Hive.app"
        action={
          <button type="button" className="round-button" aria-label="最初から再生" onClick={() => setCount(1)}>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 12a8 8 0 1 0 2.4-5.7" />
              <path d="M4 4v4h4" />
            </svg>
          </button>
        }
      >
        <ol className="chat" aria-live="polite">
          {HIVE_MESSAGES.slice(0, count).map((m, i) =>
            m.from === "me" ? (
              <li key={m.from} ref={i === count - 1 ? latestRef : undefined} className="chat__row chat__row--mine">
                <span className="stack chat__col">
                  <span className="visually-hidden">{m.who}</span>
                  <p className="chat__bubble">{m.text}</p>
                </span>
              </li>
            ) : (
              <li key={m.from} ref={i === count - 1 ? latestRef : undefined} className="chat__row">
                <HiveAvatar member={m.from} />
                <span className="stack chat__col">
                  <span className="chat__who">{m.who}</span>
                  <p className="chat__bubble" data-bot={m.from === "navis"}>
                    {m.text}
                  </p>
                </span>
              </li>
            ),
          )}
        </ol>
        {next && (
          <div className="chat__typing">
            <span className="chat__dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            {next.short}が入力中
          </div>
        )}
      </AppWindow>
      <AppTabs label="在庫管理端末" tabs={INVENTORY_TABS} />
    </Screen>
  );
}
