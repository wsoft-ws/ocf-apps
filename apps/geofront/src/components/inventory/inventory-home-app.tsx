import { AppTabs, AppWindow } from "../app-window";

// TODO: 在庫データのAPIができたら差し替える。今はデザインの値をそのまま置いている。
const MISSING_COUNT = 7;
const CHECKED_TODAY = 128;
const HIVE_UNREAD = 3;

/** 謎解き側(在庫管理部)の在庫管理端末.app ホーム */
export function InventoryHomeApp() {
  return (
    <>
      <AppWindow title="在庫管理端末.app">
        <div className="stats">
          <div className="card stat">
            <span className="icon-tile" data-tone="warm">
              <ShelfIcon />
            </span>
            <span className="stack">
              <span className="stat__label">現物なし</span>
              <span className="stat__value" data-alert="true">
                {MISSING_COUNT}
              </span>
            </span>
          </div>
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
              <h3 className="notice__title">本日の業務連絡</h3>
              <span className="notice__meta">No.2150-1101 · 在庫管理部</span>
            </span>
          </div>
          <p className="notice__body">
            いつもの棚卸し、今日もよろしくお願いします。保管庫の現物不一致が今月も複数件。通常業務と並行して、回収品の捜索にもご協力ください。
          </p>
          <button type="button" className="text-button" aria-disabled="true" title="準備中">
            ぜんぶ読む
          </button>
        </article>

        <button type="button" className="card hive-link" aria-disabled="true" title="準備中">
          <span className="hive-link__avatars" aria-hidden="true">
            <HiveAvatars />
          </span>
          <span className="hive-link__text">
            <span className="hive-link__title">Hive · コーヒー仲間</span>
            <span className="hive-link__preview">オガワ：円盤系だけ、きっちり全部…</span>
          </span>
          <span className="hive-link__count">
            <span className="visually-hidden">未読</span>
            {HIVE_UNREAD}
          </span>
        </button>
      </AppWindow>
      <AppTabs label="在庫管理端末" tabs={["ホーム", "Hive", "台帳", "地図"]} />
    </>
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

function HiveAvatars() {
  return (
    <>
      <svg width="32" height="32" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="20" fill="#D2B6A8" />
        <rect x="8" y="26" width="24" height="16" rx="10" fill="#8A7B75" />
        <circle cx="20" cy="18" r="8" fill="#F4E6D8" />
        <path d="M11 15 a9 7 0 0 1 18 0 z" fill="#3E3836" />
        <rect x="28" y="13" width="6" height="2" fill="#3E3836" />
      </svg>
      <svg width="32" height="32" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="20" fill="#E3D0C2" />
        <rect x="8" y="26" width="24" height="16" rx="10" fill="#9C8C85" />
        <circle cx="20" cy="18" r="8" fill="#F4E6D8" />
        <path d="M10 16 L20 7 L30 16 Z" fill="#E8742A" />
      </svg>
      <svg width="32" height="32" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="20" fill="#4A4547" />
        <rect x="10" y="12" width="20" height="16" rx="5" fill="#8A7B75" />
        <rect x="14" y="18" width="4" height="4" fill="#F2C89B" />
        <rect x="22" y="18" width="4" height="4" fill="#F2C89B" />
      </svg>
    </>
  );
}
