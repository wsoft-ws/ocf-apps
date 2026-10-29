import { Link, getRouteApi } from "@tanstack/react-router";
import { useEffect, useState, type CSSProperties } from "react";

import { DEBRIS_CATEGORIES, type Debris, type DebrisCategory, type DebrisIcon } from "../../data/pod";
import {
  hasCelebrated,
  isCollectionComplete,
  reloadCollection,
  rememberCelebrated,
  setCollectionDemo,
  useCollection,
} from "../../lib/collection";
import { AppTabs, AppWindow } from "../app-window";
import { Screen, ScreenBar } from "../screen";
import { POD_TABS } from "../tabs";
import { OrbitDebrisArt } from "./orbit-art";
import { PodIcon } from "./pod-icon";

const routeApi = getRouteApi("/_stage/blast/collection");

/** 未発見のデブリのシルエットの色(一覧・詳細) */
const SILHOUETTE = { tile: "#D3D9E8", detail: "#B9C2D9" };

/** 最初に詳細を出すデブリ。ゴールデンレコードを持っていればそれ、なければ最後に回収したもの */
function initialSelection(collection: Debris[]): string | null {
  const found = collection.filter((d) => d.foundAt !== undefined);
  const record = found.find((d) => d.icon === "record");
  if (record) return record.no;
  const latest = found.reduce<Debris | undefined>(
    (acc, d) => (acc === undefined || (d.foundAt ?? "") > (acc.foundAt ?? "") ? d : acc),
    undefined,
  );
  return latest?.no ?? null;
}

/** 回収したデブリの図鑑。上に選んだデブリの詳細、下にカテゴリで絞れる全種類の一覧(未発見はシルエット) */
export function CollectionScreen() {
  const { demo } = routeApi.useSearch();
  const collectionState = useCollection();
  const { status, collection } = collectionState;
  // undefined のあいだは自動で選ぶ(回収状況が読み込まれてから決まるため)
  const [pickedNo, setPickedNo] = useState<string | null | undefined>(undefined);
  const [category, setCategory] = useState<DebrisCategory | "all">("all");
  // auto: 初めて全種そろったときだけ自動で開く
  const [celebration, setCelebration] = useState<"auto" | "open" | "closed">("auto");
  const selectedNo = pickedNo === undefined ? initialSelection(collection) : pickedNo;
  const selected = collection.find((d) => d.no === selectedNo);
  const foundCount = collection.filter((d) => d.foundAt !== undefined).length;
  const complete = isCollectionComplete(collectionState);
  const progress = (foundCount / collection.length) * 100;
  const celebrating = celebration === "open" || (celebration === "auto" && complete && !hasCelebrated());

  // プレイのたびに増えるので、開くたびに読み直す
  useEffect(() => {
    reloadCollection();
  }, []);

  useEffect(() => {
    if (demo !== undefined) setCollectionDemo(demo === "off" ? undefined : demo);
  }, [demo]);

  function closeCelebration() {
    rememberCelebrated();
    setCelebration("closed");
  }

  return (
    <Screen
      headHeight={230}
      overlap={40}
      art={<OrbitDebrisArt variant="collection" />}
      overlay={celebrating && <Celebration collection={collection} onClose={closeCelebration} />}
      head={
        <>
          <ScreenBar />
          <h1 className="screen-heading">デブリ・コレクション</h1>
          <span className="screen-progress">
            <span className="screen-count screen-count--sub">
              {String(foundCount).padStart(2, "0")}
              <span className="screen-count__total"> / {collection.length}</span>
            </span>
            <span
              className="debris-meter"
              role="progressbar"
              aria-label="回収したデブリ"
              aria-valuenow={foundCount}
              aria-valuemax={collection.length}
              style={{ "--progress": `${progress}%`, "--tick": `${100 / collection.length}%` } as CSSProperties}
            />
          </span>
        </>
      }
    >
      <AppWindow title="コレクション.app">
        {status === "loading" && <span className="hint hint--center">読み込み中…</span>}
        {status === "failed" && (
          <>
            <span className="hint hint--center">読み込みに失敗しました</span>
            <button type="button" className="pod-name__retry" onClick={reloadCollection}>
              再試行
            </button>
          </>
        )}
        {status === "ready" && (selected ? <DebrisDetail debris={selected} /> : <EmptyDetail />)}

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
          {collection
            .filter((d) => category === "all" || d.category === category)
            .map((d) => {
              const found = d.foundAt !== undefined;
              return (
                <li key={d.no}>
                  <button
                    type="button"
                    className="debris"
                    data-found={found}
                    aria-pressed={d.no === selectedNo}
                    aria-label={found ? undefined : `未発見 No.${d.no}`}
                    onClick={() => setPickedNo(d.no)}
                  >
                    <span className="debris__art" data-tone={found ? d.tone : undefined}>
                      <span className="debris__no">{d.no}</span>
                      <DebrisGlyph icon={d.icon} size={found ? 46 : 44} tint={found ? undefined : SILHOUETTE.tile} />
                    </span>
                    <span className="debris__name">{found ? d.name : "？？？"}</span>
                  </button>
                </li>
              );
            })}
        </ul>
        {complete ? (
          <>
            <span className="hint hint--center">全{collection.length}種、コンプリート！</span>
            <button type="button" className="celebrate-reopen" onClick={() => setCelebration("open")}>
              コンプリートの記念を見る
            </button>
          </>
        ) : (
          <span className="hint hint--center">ミッションをこなすと、新しいデブリが見つかることがあります</span>
        )}
      </AppWindow>
      <AppTabs label="Pod設定" tabs={POD_TABS} />
    </Screen>
  );
}

/** 紙吹雪(左からの位置%・幅・高さ・色・落ちる秒数・遅れ) */
const CONFETTI: [number, number, number, string, number, number][] = [
  [6, 7, 11, "#F2B79A", 3.2, 0],
  [14, 6, 9, "#7C95E6", 2.6, 0.6],
  [23, 8, 8, "#D9A85E", 3.6, 0.2],
  [31, 5, 12, "#EEF0F5", 2.9, 1.1],
  [40, 7, 10, "#F2B79A", 3.3, 0.8],
  [49, 6, 6, "#C9D1E6", 2.7, 0.3],
  [57, 8, 11, "#D9A85E", 3.1, 1.4],
  [66, 5, 9, "#7C95E6", 2.5, 0.5],
  [74, 7, 7, "#EEF0F5", 3.4, 0.1],
  [82, 6, 12, "#F2B79A", 2.8, 0.9],
  [90, 8, 9, "#D9A85E", 3.0, 0.4],
  [96, 5, 10, "#C9D1E6", 2.6, 1.2],
];

/** 全種そろったときのお祝い(回収報告.app)。ごほうびのアイコン「コレクター」を案内する */
function Celebration({ collection, onClose }: { collection: Debris[]; onClose: () => void }) {
  return (
    <div
      className="celebrate"
      role="dialog"
      aria-modal="true"
      aria-label="コンプリート"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      {CONFETTI.map(([left, width, height, color, duration, delay]) => (
        <span
          key={left}
          className="celebrate__confetti"
          style={{
            left: `${left}%`,
            width,
            height,
            background: color,
            animationDuration: `${duration}s`,
            animationDelay: `${delay}s`,
          }}
        />
      ))}
      <div className="celebrate__card">
        <div className="app-window__titlebar">
          <span className="app-window__rule" />
          <h2 className="app-window__title">回収報告.app</h2>
          <span className="app-window__rule" />
        </div>
        <div className="celebrate__body">
          <span className="celebrate__eyebrow">COMPLETE</span>
          <span className="celebrate__title">コンプリート！</span>
          <span className="celebrate__lead">
            全{collection.length}種のデブリを、ぜんぶ回収しました。
            <br />
            軌道がすこし、きれいになりました。
          </span>
          <div className="celebrate__debris" aria-hidden="true">
            {collection.map((d) => (
              <span key={d.no} className="celebrate__debris-item" data-tone={d.tone}>
                <DebrisGlyph icon={d.icon} size={28} />
              </span>
            ))}
          </div>
          <div className="celebrate__reward">
            <span className="celebrate__reward-icon">
              <PodIcon icon="collector" size={46} />
            </span>
            <span className="stack">
              <span className="celebrate__reward-label">ごほうび</span>
              <span className="celebrate__reward-name">アイコン「コレクター」</span>
              <span className="celebrate__reward-note">Pod設定のアイコンで選べるようになりました</span>
            </span>
          </div>
          <div className="celebrate__actions">
            <button type="button" className="sheet__cancel" onClick={onClose}>
              とじる
            </button>
            <Link to="/blast" search={{ icon: "collector" }} className="sheet__apply" onClick={rememberCelebrated}>
              アイコンを設定する
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 選んだデブリの詳細。未発見のものは名前を伏せてシルエットだけ出す */
function DebrisDetail({ debris }: { debris: Debris }) {
  const found = debris.foundAt !== undefined;
  return (
    <article className="debris-detail" data-found={found} aria-live="polite">
      <span className="debris-detail__art" data-tone={found ? debris.tone : undefined}>
        <span className="debris__no">No.{debris.no}</span>
        <DebrisGlyph icon={debris.icon} size={78} tint={found ? undefined : SILHOUETTE.detail} />
      </span>
      <span className="debris-detail__text">
        <h2 className="debris-detail__name">{found ? debris.name : "？？？"}</h2>
        <span className="debris-detail__note">{found ? debris.note : "まだ見つかっていません。"}</span>
        <span className="debris-detail__meta">
          <span>{found ? debris.mission : "ミッションをこなすと見つかるかも"}</span>
          {found && <span className="debris-detail__time">{debris.foundAt}</span>}
        </span>
      </span>
    </article>
  );
}

/** まだ1つも回収していないときの案内 */
function EmptyDetail() {
  return (
    <div className="debris-empty">
      <svg width="56" height="56" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="19" fill="#DDE2EE" />
        <ellipse cx="20" cy="24" rx="11" ry="7" fill="#EEF0F5" stroke="#1B2238" strokeWidth="1.8" />
        <ellipse cx="20" cy="24" rx="16" ry="2.8" fill="#8C9BC0" stroke="#1B2238" strokeWidth="1.4" />
        <circle cx="20" cy="14" r="2.4" fill="#F2B79A" stroke="#1B2238" strokeWidth="1.2" />
      </svg>
      <span className="debris-empty__text">
        <span className="debris-empty__title">まだ何も回収していません</span>
        <span className="debris-empty__lead">ミッションでデブリを撃ち落とすと、ここに集まっていきます。</span>
      </span>
    </div>
  );
}

/** デブリの絵(64×64)。tint を渡すと全部その色で塗ったシルエットになる */
function DebrisGlyph({ icon, size, tint }: { icon: DebrisIcon; size: number; tint?: string }) {
  const c = (color: string) => tint ?? color;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <DebrisShape icon={icon} c={c} />
    </svg>
  );
}

function DebrisShape({ icon, c }: { icon: DebrisIcon; c: (color: string) => string }) {
  switch (icon) {
    case "antenna":
      return (
        <>
          <rect x="30" y="34" width="4" height="20" fill={c("#5B6B93")} />
          <rect x="20" y="52" width="24" height="5" rx="2.5" fill={c("#2B3550")} />
          <path d="M10 14 Q32 52 54 14 Z" fill={c("#C9D1E6")} stroke={c("#2B3550")} strokeWidth="2" />
          <line x1="32" y1="31" x2="32" y2="14" stroke={c("#2B3550")} strokeWidth="2" />
          <circle cx="32" cy="12" r="3.5" fill={c("#F2B79A")} />
        </>
      );
    case "battery":
      return (
        <>
          <rect x="14" y="16" width="36" height="40" rx="5" fill={c("#2B3550")} />
          <rect x="24" y="9" width="16" height="8" rx="2" fill={c("#5B6B93")} />
          <path d="M35 22 L24 39 h8 l-4 12 l13 -19 h-8 z" fill={c("#F2B79A")} />
        </>
      );
    case "pod":
      return (
        <>
          <path d="M32 8 C46 8 50 26 50 40 v8 H14 v-8 C14 26 18 8 32 8 Z" fill={c("#EEF0F5")} stroke={c("#2B3550")} strokeWidth="2" />
          <circle cx="32" cy="26" r="7" fill={c("#5B6B93")} stroke={c("#2B3550")} strokeWidth="2" />
          <path d="M16 48 L10 58 M48 48 L54 58" stroke={c("#2B3550")} strokeWidth="3" strokeLinecap="round" />
          <path d="M26 50 l6 9 l6 -9 z" fill={c("#F2B79A")} />
        </>
      );
    case "supply":
      return (
        <>
          <path d="M10 33 l-6 -6 v12 z" fill={c("#F2B79A")} />
          <rect x="10" y="22" width="34" height="22" rx="4" fill={c("#C9D1E6")} stroke={c("#2B3550")} strokeWidth="2" />
          <path d="M44 22 L57 33 L44 44 Z" fill={c("#EEF0F5")} stroke={c("#2B3550")} strokeWidth="2" />
          <rect x="15" y="27" width="9" height="12" fill={c("#D9A85E")} />
          <rect x="27" y="27" width="9" height="12" fill={c("#D9A85E")} />
        </>
      );
    case "solar":
      return (
        <g transform="rotate(-12 32 32)">
          <rect x="5" y="20" width="22" height="24" fill={c("#2B3550")} />
          <rect x="37" y="20" width="22" height="24" fill={c("#2B3550")} />
          <path d="M5 28h22M5 36h22M16 20v24M37 28h22M37 36h22M48 20v24" stroke={c("#7C95E6")} strokeWidth="1.5" />
          <rect x="27" y="30" width="10" height="4" fill={c("#8C9BC0")} />
        </g>
      );
    case "xenon":
      return (
        <>
          <polygon points="50,26 62,32 50,38" fill={c("#F2B79A")} />
          <polygon points="6,20 34,20 52,32 34,44 6,44" fill={c("#2B3550")} />
          <rect x="14" y="20" width="5" height="24" fill={c("#5B6B93")} />
          <rect x="24" y="20" width="5" height="24" fill={c("#5B6B93")} />
        </>
      );
    case "suit":
      return (
        <>
          <rect x="12" y="30" width="8" height="18" rx="4" fill={c("#8C9BC0")} />
          <rect x="44" y="30" width="8" height="18" rx="4" fill={c("#8C9BC0")} />
          <rect x="18" y="28" width="28" height="24" rx="9" fill={c("#EEF0F5")} />
          <rect x="22" y="48" width="8" height="12" rx="3" fill={c("#8C9BC0")} />
          <rect x="34" y="48" width="8" height="12" rx="3" fill={c("#8C9BC0")} />
          <circle cx="32" cy="20" r="12" fill={c("#EEF0F5")} />
          <ellipse cx="32" cy="20" rx="8" ry="6.5" fill={c("#2B3550")} />
          <rect x="26" y="34" width="12" height="7" rx="2" fill={c("#5B6B93")} />
        </>
      );
    case "record":
      return (
        <>
          <circle cx="32" cy="32" r="24" fill={c("#D9A85E")} />
          <circle cx="32" cy="32" r="16" fill={c("#C18F4A")} />
          <circle cx="32" cy="32" r="9" fill={c("#D9A85E")} />
          <circle cx="32" cy="32" r="3" fill={c("#2B3550")} />
          <rect x="30" y="9" width="4" height="5" fill={c("#2B3550")} />
          <rect x="50" y="30" width="5" height="4" fill={c("#2B3550")} />
        </>
      );
    case "bolt":
      return (
        <>
          <path d="M20 10 h24 l6 10 -6 10 h-24 l-6 -10 z" fill={c("#8C9BC0")} stroke={c("#2B3550")} strokeWidth="2" />
          <rect x="27" y="30" width="10" height="26" fill={c("#5B6B93")} stroke={c("#2B3550")} strokeWidth="2" />
          <path d="M27 37 h10 M27 43 h10 M27 49 h10" stroke={c("#2B3550")} strokeWidth="1.5" />
        </>
      );
    case "tire":
      return (
        <>
          <circle cx="32" cy="32" r="23" fill={c("#2B3550")} />
          <circle cx="32" cy="32" r="12" fill={c("#8C9BC0")} />
          <circle cx="32" cy="32" r="4" fill={c("#2B3550")} />
          <path
            d="M32 9 v6 M32 49 v6 M9 32 h6 M49 32 h6 M16 16 l4 4 M44 44 l4 4 M48 16 l-4 4 M16 48 l4 -4"
            stroke={c("#5B6B93")}
            strokeWidth="3"
            strokeLinecap="round"
          />
        </>
      );
    case "arm":
      return (
        <>
          <rect x="8" y="50" width="22" height="8" rx="2" fill={c("#2B3550")} />
          <path
            d="M19 50 L24 30 L44 20"
            stroke={c("#8C9BC0")}
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <circle cx="24" cy="30" r="5" fill={c("#5B6B93")} />
          <path d="M46 19 l9 -7 M46 21 l9 7" stroke={c("#2B3550")} strokeWidth="4" strokeLinecap="round" />
          <circle cx="44" cy="20" r="4" fill={c("#F2B79A")} />
        </>
      );
    case "wrench":
      return (
        <g transform="rotate(-45 32 32)">
          <rect x="28" y="24" width="8" height="32" rx="3" fill={c("#8C9BC0")} stroke={c("#2B3550")} strokeWidth="2" />
          <path d="M20 8 h24 v14 h-24 z" fill={c("#C9D1E6")} stroke={c("#2B3550")} strokeWidth="2" />
          <rect x="27" y="8" width="10" height="8" fill={c("#DDE2EE")} />
          <rect x="38" y="22" width="4" height="6" fill={c("#5B6B93")} />
        </g>
      );
    case "ratchet":
      return (
        <g transform="rotate(-45 32 32)">
          <rect x="28" y="27" width="8" height="31" rx="3.5" fill={c("#8C9BC0")} stroke={c("#2B3550")} strokeWidth="2" />
          <rect x="28" y="44" width="8" height="12" rx="3" fill={c("#2B3550")} />
          <circle cx="32" cy="19" r="11" fill={c("#C9D1E6")} stroke={c("#2B3550")} strokeWidth="2" />
          <circle cx="32" cy="19" r="5" fill={c("#DDE2EE")} stroke={c("#2B3550")} strokeWidth="2" />
          <rect x="29.5" y="16.5" width="5" height="5" fill={c("#2B3550")} />
          <path d="M38 25 l5 3" stroke={c("#F2B79A")} strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case "hammer":
      return (
        <g transform="rotate(-20 32 32)">
          <rect x="29" y="24" width="7" height="34" rx="2" fill={c("#C18F4A")} stroke={c("#2B3550")} strokeWidth="2" />
          <rect x="14" y="10" width="36" height="15" rx="3" fill={c("#5B6B93")} stroke={c("#2B3550")} strokeWidth="2" />
        </g>
      );
  }
}
