import { COLLECTION, COLLECTION_TOTAL, type DebrisIcon } from "../../data/pod";
import { AppTabs, AppWindow } from "../app-window";
import { POD_TABS } from "../tabs";
import { ArrowIcon, Screen, ScreenBar } from "../screen";
import { useStage } from "../flow/stage-context";
import { OrbitDebrisArt } from "./orbit-art";

/** 回収したデブリの図鑑 */
export function CollectionScreen() {
  const { travel } = useStage();
  const found = COLLECTION.filter((c) => c.icon).length;

  return (
    <Screen
      headHeight={230}
      overlap={36}
      art={<OrbitDebrisArt variant="collection" />}
      head={
        <>
          <ScreenBar />
          <h1 className="screen-heading">デブリ・コレクション</h1>
          <span className="screen-count screen-count--sub">
            {String(found).padStart(2, "0")}
            <span className="screen-count__total"> / {COLLECTION_TOTAL}</span>
          </span>
        </>
      }
    >
      <AppWindow title="コレクション.app">
        <ul className="debris-grid">
          {COLLECTION.map((c) =>
            c.icon ? (
              <li key={c.no} className="card debris">
                <span className="debris__art" data-tone={c.tone}>
                  <span className="debris__no">{c.no}</span>
                  <DebrisGlyph icon={c.icon} />
                </span>
                <span className="debris__caption">
                  <span className="debris__name">{c.name}</span>
                  {c.note && <span className="debris__note">{c.note}</span>}
                </span>
              </li>
            ) : (
              <li key={c.no} className="debris debris--unknown">
                <span className="debris__art">
                  <span className="debris__no">{c.no}</span>
                  <span className="debris__unknown-mark" aria-hidden="true">
                    ?
                  </span>
                </span>
                <span className="debris__caption">まだ見つけていない</span>
              </li>
            ),
          )}
        </ul>
        <button type="button" className="dashed-link" onClick={travel}>
          <ArrowIcon direction="down" />
          回収したコレクションは、地上の在庫管理部の保管庫へ送られます
        </button>
      </AppWindow>
      <AppTabs label="Pod設定" tabs={POD_TABS} />
    </Screen>
  );
}

function DebrisGlyph({ icon }: { icon: DebrisIcon }) {
  switch (icon) {
    case "telescope":
      return (
        <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
          <polygon points="28,40 20,58 24,58 31,44" fill="#5B6B93" />
          <polygon points="32,40 40,58 44,58 35,42" fill="#5B6B93" />
          <polygon points="8,40 46,18 52,28 14,50" fill="#2B3550" />
          <circle cx="50" cy="22" r="7" fill="#C9D1E6" />
          <circle cx="50" cy="22" r="3" fill="#F2B79A" />
        </svg>
      );
    case "engine":
      return (
        <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
          <polygon points="50,26 62,32 50,38" fill="#F2B79A" />
          <polygon points="6,20 34,20 52,32 34,44 6,44" fill="#2B3550" />
          <rect x="14" y="20" width="5" height="24" fill="#5B6B93" />
          <rect x="24" y="20" width="5" height="24" fill="#5B6B93" />
        </svg>
      );
    case "suit":
      return (
        <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
          <rect x="12" y="30" width="8" height="18" rx="4" fill="#8C9BC0" />
          <rect x="44" y="30" width="8" height="18" rx="4" fill="#8C9BC0" />
          <rect x="18" y="28" width="28" height="24" rx="9" fill="#EEF0F5" />
          <rect x="22" y="48" width="8" height="12" rx="3" fill="#8C9BC0" />
          <rect x="34" y="48" width="8" height="12" rx="3" fill="#8C9BC0" />
          <circle cx="32" cy="20" r="12" fill="#EEF0F5" />
          <ellipse cx="32" cy="20" rx="8" ry="6.5" fill="#2B3550" />
          <rect x="26" y="34" width="12" height="7" rx="2" fill="#5B6B93" />
        </svg>
      );
    case "helmet":
      return (
        <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M12 52 V36 a20 20 0 0 1 40 0 V52 Z" fill="#EEF0F5" />
          <rect x="12" y="48" width="40" height="6" rx="2" fill="#8C9BC0" />
          <path d="M18 36 a14 11 0 0 1 28 0 v4 a14 7 0 0 1 -28 0 z" fill="#2B3550" />
          <ellipse cx="25" cy="33" rx="3" ry="2" fill="#5B6B93" />
        </svg>
      );
    case "disc":
      return (
        <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="24" fill="#D9A85E" />
          <circle cx="32" cy="32" r="16" fill="#C18F4A" />
          <circle cx="32" cy="32" r="9" fill="#D9A85E" />
          <circle cx="32" cy="32" r="3" fill="#2B3550" />
          <rect x="30" y="9" width="4" height="5" fill="#2B3550" />
          <rect x="50" y="30" width="5" height="4" fill="#2B3550" />
        </svg>
      );
    case "sheet":
      return (
        <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M6 18 q13 -8 26 0 t26 0 v28 q-13 -8 -26 0 t-26 0 z" fill="#E8C27A" />
          <path d="M19 16 v30 M32 18 v30 M45 16 v30" stroke="#D3A85A" strokeWidth="2" />
        </svg>
      );
  }
}
