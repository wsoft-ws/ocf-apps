import { Link } from "@tanstack/react-router";

import { CHECKED_TODAY, HIVE_MESSAGES, MISSING_COUNT, NOTICE, TODAY } from "../../data/inventory";
import { AppTabs, AppWindow } from "../app-window";
import { TicketIcon } from "../booking-ticket";
import { INVENTORY_TABS } from "../tabs";
import { DeptChip, Screen, ScreenBar } from "../screen";
import { HiveAvatar } from "./hive-avatar";

// TODO: 既読管理ができたら数える。今はデザインの値
const HIVE_UNREAD = 3;
const HIVE_PREVIEW = HIVE_MESSAGES[1];

/** 謎解き側(在庫管理部)のホーム。在庫管理端末.app */
export function InventoryHomeScreen() {
  return (
    <Screen
      headHeight={290}
      overlap={64}
      head={
        <>
          <ScreenBar />
          <h1 className="screen-title">{TODAY}</h1>
          <span className="chip-row">
            <DeptChip />
            <Link to="/mistery/shift" className="head-chip">
              <TicketIcon />
              勤務予定
            </Link>
          </span>
        </>
      }
    >
      <AppWindow title="在庫管理端末.app">
        <div className="stats">
          <Link to="/mistery/ledger" search={{ filter: "missing" }} className="card stat">
            <span className="icon-tile" data-tone="warm">
              <ShelfIcon />
            </span>
            <span className="stack">
              <span className="stat__label">現物なし</span>
              <span className="stat__value" data-alert="true">
                {MISSING_COUNT}
              </span>
            </span>
          </Link>
          <div className="card stat">
            <span className="icon-tile">
              <ClipboardIcon />
            </span>
            <span className="stack">
              <span className="stat__label">本日の照合</span>
              <span className="stat__value">{CHECKED_TODAY}</span>
            </span>
          </div>
        </div>

        <article className="card notice">
          <div className="notice__head">
            <span className="icon-tile">
              <MailIcon />
            </span>
            <span className="stack">
              <h3 className="notice__title">{NOTICE.title}</h3>
              <span className="notice__meta">{NOTICE.no} · 在庫管理部</span>
            </span>
          </div>
          <p className="notice__body">{NOTICE.body}</p>
          <button type="button" className="text-button" aria-disabled="true" title="準備中">
            ぜんぶ読む
          </button>
        </article>

        <Link to="/mistery/hive" className="card hive-link">
          <span className="hive-link__avatars">
            <HiveAvatar member="ogawa" size={32} />
            <HiveAvatar member="saeki" size={32} />
            <HiveAvatar member="navis" size={32} />
          </span>
          <span className="hive-link__text">
            <span className="hive-link__title">Hive · コーヒー仲間</span>
            <span className="hive-link__preview">
              {HIVE_PREVIEW.short}：{HIVE_PREVIEW.text}
            </span>
          </span>
          <span className="hive-link__count">
            <span className="visually-hidden">未読</span>
            {HIVE_UNREAD}
          </span>
        </Link>
      </AppWindow>
      <AppTabs label="在庫管理端末" tabs={INVENTORY_TABS} />
    </Screen>
  );
}

function ShelfIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 48 48" aria-hidden="true">
      <rect x="6" y="10" width="36" height="4" fill="#8A7B75" />
      <rect x="6" y="28" width="36" height="4" fill="#8A7B75" />
      <rect x="10" y="16" width="9" height="12" fill="#C9A27E" />
      <rect x="21" y="19" width="7" height="9" fill="#B48C68" />
      <circle cx="36" cy="22" r="5" fill="none" stroke="#E8742A" strokeWidth="2" strokeDasharray="2 2" />
      <rect x="10" y="34" width="12" height="8" fill="#B48C68" />
    </svg>
  );
}

function ClipboardIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 48 48" aria-hidden="true">
      <rect x="10" y="8" width="28" height="34" rx="3" fill="#C9B9AC" />
      <rect x="18" y="5" width="12" height="7" rx="2" fill="#8A7B75" />
      <rect x="15" y="18" width="18" height="3" fill="#FBF8F4" />
      <rect x="15" y="25" width="18" height="3" fill="#FBF8F4" />
      <rect x="15" y="32" width="11" height="3" fill="#FBF8F4" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 48 48" aria-hidden="true">
      <rect x="6" y="12" width="36" height="26" rx="3" fill="#C9B9AC" />
      <path d="M6 15 L24 28 L42 15 V12 H6 Z" fill="#8A7B75" />
      <circle cx="38" cy="12" r="5" fill="#E8742A" />
    </svg>
  );
}
