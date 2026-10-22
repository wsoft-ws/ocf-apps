import { useState, type CSSProperties } from "react";

import {
  COLLECTION,
  COLLECTION_TOTAL,
  DEBRIS_CATEGORIES,
  type Debris,
  type DebrisCategory,
  type DebrisIcon,
} from "../../data/pod";
import { TODAY } from "../../data/inventory";
import { AppTabs, AppWindow } from "../app-window";
import { useStage } from "../flow/stage-context";
import { ArrowIcon, Screen, ScreenBar } from "../screen";
import { POD_TABS } from "../tabs";
import { OrbitDebrisArt } from "./orbit-art";

type FoundDebris = Debris & { found: NonNullable<Debris["found"]> };

const FOUND = COLLECTION.filter((c): c is FoundDebris => c.found !== undefined);

/** 回収したデブリの図鑑。上に選んだデブリの詳細、下にカテゴリで絞れる一覧 */
export function CollectionScreen() {
  const { travel } = useStage();
  const [selectedNo, setSelectedNo] = useState("12");
  const [category, setCategory] = useState<DebrisCategory | "all">("all");
  const selected = FOUND.find((c) => c.no === selectedNo) ?? FOUND[0];
  const progress = (FOUND.length / COLLECTION_TOTAL) * 100;

  return (
    <Screen
      headHeight={230}
      overlap={40}
      art={<OrbitDebrisArt variant="collection" />}
      head={
        <>
          <ScreenBar />
          <h1 className="screen-heading">デブリ・コレクション</h1>
          <span className="screen-progress">
            <span className="screen-count screen-count--sub">
              {String(FOUND.length).padStart(2, "0")}
              <span className="screen-count__total"> / {COLLECTION_TOTAL}</span>
            </span>
            <span
              className="debris-meter"
              role="progressbar"
              aria-label="回収したデブリ"
              aria-valuenow={FOUND.length}
              aria-valuemax={COLLECTION_TOTAL}
              style={{ "--progress": `${progress}%`, "--tick": `${100 / COLLECTION_TOTAL}%` } as CSSProperties}
            />
          </span>
        </>
      }
    >
      <AppWindow title="コレクション.app">
        <article className="debris-detail" aria-live="polite">
          <span className="debris-detail__art" data-tone={selected.found.tone}>
            <span className="debris__no">No.{selected.no}</span>
            <DebrisGlyph icon={selected.found.icon} size={78} />
          </span>
          <span className="debris-detail__text">
            <span className="debris-detail__title">
              <h2 className="debris-detail__name">{selected.found.name}</h2>
              <span className="debris-detail__rarity" aria-label={`レア度 ${selected.found.rarity}`}>
                {"★".repeat(selected.found.rarity)}
                {"☆".repeat(3 - selected.found.rarity)}
              </span>
            </span>
            <span className="debris-detail__note">{selected.found.note}</span>
            <span className="debris-detail__meta">
              <span>{selected.found.mission}</span>
              <span className="debris-detail__time">
                {selected.found.date ?? TODAY} {selected.found.time}
              </span>
            </span>
            <button type="button" className="sent-chip" onClick={() => travel("/mistery/ledger")}>
              <ArrowIcon direction="down" />
              在庫管理部へ送付済
            </button>
          </span>
        </article>

        <div className="category-chips" role="group" aria-label="カテゴリで絞り込む">
          {DEBRIS_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className="category-chip"
              aria-pressed={c.id === category}
              onClick={() => setCategory(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>

        <ul className="debris-grid">
          {COLLECTION.filter((c) => category === "all" || c.category === category).map((c) =>
            c.found ? (
              <li key={c.no}>
                <button
                  type="button"
                  className="debris"
                  aria-pressed={c.no === selected.no}
                  onClick={() => setSelectedNo(c.no)}
                >
                  <span className="debris__art" data-tone={c.found.tone}>
                    <span className="debris__no">{c.no}</span>
                    <DebrisGlyph icon={c.found.icon} size={46} />
                  </span>
                  <span className="debris__name">{c.found.name}</span>
                </button>
              </li>
            ) : (
              <li key={c.no} className="debris debris--unknown">
                <span className="debris__art">
                  <span className="debris__no">{c.no}</span>
                  <span className="debris__unknown-mark" aria-hidden="true">
                    ?
                  </span>
                </span>
                <span className="debris__name">未発見</span>
              </li>
            ),
          )}
        </ul>
        <span className="hint hint--center">ミッションをこなすと、新しいデブリが見つかることがあります</span>
      </AppWindow>
      <AppTabs label="Pod設定" tabs={POD_TABS} />
    </Screen>
  );
}

function DebrisGlyph({ icon, size }: { icon: DebrisIcon; size: number }) {
  switch (icon) {
    case "telescope":
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <polygon points="28,40 20,58 24,58 31,44" fill="#5B6B93" />
          <polygon points="32,40 40,58 44,58 35,42" fill="#5B6B93" />
          <polygon points="8,40 46,18 52,28 14,50" fill="#2B3550" />
          <circle cx="50" cy="22" r="7" fill="#C9D1E6" />
          <circle cx="50" cy="22" r="3" fill="#F2B79A" />
        </svg>
      );
    case "engine":
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <polygon points="50,26 62,32 50,38" fill="#F2B79A" />
          <polygon points="6,20 34,20 52,32 34,44 6,44" fill="#2B3550" />
          <rect x="14" y="20" width="5" height="24" fill="#5B6B93" />
          <rect x="24" y="20" width="5" height="24" fill="#5B6B93" />
        </svg>
      );
    case "suit":
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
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
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path d="M12 52 V36 a20 20 0 0 1 40 0 V52 Z" fill="#EEF0F5" />
          <rect x="12" y="48" width="40" height="6" rx="2" fill="#8C9BC0" />
          <path d="M18 36 a14 11 0 0 1 28 0 v4 a14 7 0 0 1 -28 0 z" fill="#2B3550" />
          <ellipse cx="25" cy="33" rx="3" ry="2" fill="#5B6B93" />
        </svg>
      );
    case "disc":
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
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
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path d="M6 18 q13 -8 26 0 t26 0 v28 q-13 -8 -26 0 t-26 0 z" fill="#E8C27A" />
          <path d="M19 16 v30 M32 18 v30 M45 16 v30" stroke="#D3A85A" strokeWidth="2" />
        </svg>
      );
  }
}
