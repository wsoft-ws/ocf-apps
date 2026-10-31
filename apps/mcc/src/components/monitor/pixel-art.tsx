/**
 * 会場モニター(スコアリザルト)用の絵。PodアイコンとデブリはスマホアプリのPod設定
 * (apps/geofront/src/components/pod/pod-icon.tsx, collection-screen.tsx)と同じ絵にする。
 * 別アプリなので複製して持つ。geofront側の絵を変えたらこちらも合わせること。
 */

const INK = "#1B2238";

/** Podアイコンの番号(0〜10、mantleのusers.icon)の並び。geofrontのPOD_ICONSと同じ順 */
const POD_ICON_IDS = [
  "std",
  "blue",
  "peach",
  "night",
  "ring",
  "ears",
  "antenna",
  "star",
  "helm",
  "crown",
  "collector",
] as const;
type PodIconId = (typeof POD_ICON_IDS)[number];

type Palette = { body: string; rim: string; tip?: string };

const POD_PALETTE: Partial<Record<PodIconId, Palette>> = {
  std: { body: "#EEF0F5", rim: "#8C9BC0", tip: "#F2B79A" },
  blue: { body: "#7C95E6", rim: "#C9D1E6", tip: "#F2B79A" },
  peach: { body: "#F2B79A", rim: "#8C9BC0", tip: "#EEF0F5" },
  night: { body: "#2B3550", rim: "#C9D1E6", tip: "#D9A85E" },
  star: { body: "#EEF0F5", rim: "#8C9BC0", tip: "#D9A85E" },
  ears: { body: "#EEF0F5", rim: "#8C9BC0" },
  antenna: { body: "#C9D1E6", rim: "#8C9BC0" },
  helm: { body: "#EEF0F5", rim: "#8C9BC0" },
  crown: { body: "#2B3550", rim: "#D9A85E" },
  collector: { body: "#EEF0F5", rim: "#F2B79A", tip: "#D9A85E" },
};

/** ランキングに出すPodのアイコン。iconはmantleのusers.icon(0〜10)。範囲外は「ふつう」 */
export function PodIcon({ icon, size }: { icon: number | undefined; size: number }) {
  const id: PodIconId = POD_ICON_IDS[icon ?? 0] ?? "std";
  const p = POD_PALETTE[id];
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className="shrink-0 overflow-visible" aria-hidden="true">
      {id === "ring" ? (
        <>
          <ellipse cx="20" cy="24" rx="19" ry="5" fill="none" stroke={INK} strokeWidth="3.4" transform="rotate(-14 20 24)" />
          <ellipse cx="20" cy="24" rx="19" ry="5" fill="none" stroke="#D9A85E" strokeWidth="2" transform="rotate(-14 20 24)" />
          <ellipse cx="20" cy="25" rx="12" ry="8" fill="#EEF0F5" stroke={INK} strokeWidth="2" />
          <Mast tip="#7C95E6" />
        </>
      ) : (
        <>
          {id === "ears" && (
            <path
              d="M11 19 L12 10 L18 16 Z M29 19 L28 10 L22 16 Z"
              fill="#EEF0F5"
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          )}
          {id === "antenna" && (
            <>
              <path d="M15 17 L11 7 M25 17 L29 7" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
              <circle cx="11" cy="7" r="2.4" fill="#F2B79A" stroke={INK} strokeWidth="1.2" />
              <circle cx="29" cy="7" r="2.4" fill="#F2B79A" stroke={INK} strokeWidth="1.2" />
            </>
          )}
          {id === "helm" && (
            <>
              <path d="M9 23 V18 a11 11 0 0 1 22 0 V23 Z" fill="#FFFFFF" stroke={INK} strokeWidth="1.6" />
              <path d="M13 19 a7 6 0 0 1 14 0 v2 a7 3 0 0 1 -14 0 z" fill="#2B3550" />
            </>
          )}
          {id === "crown" && (
            <path
              d="M12 15 L13 6 L17 10 L20 4 L23 10 L27 6 L28 15 Z"
              fill="#D9A85E"
              stroke={INK}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          )}
          <ellipse cx="20" cy="25" rx="12" ry="8" fill={p?.body} stroke={INK} strokeWidth="2" />
          <ellipse cx="20" cy="25" rx="18" ry="3.2" fill={p?.rim} stroke={INK} strokeWidth="1.5" />
          {id === "star" && (
            <path
              d="M20 18.5 l1.6 3.2 3.5 .5 -2.5 2.4 .6 3.4 -3.2 -1.7 -3.2 1.7 .6 -3.4 -2.5 -2.4 3.5 -.5 z"
              fill="#D9A85E"
              stroke={INK}
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
          )}
          {p?.tip && <Mast tip={p.tip} />}
          {id === "collector" && <CollectorArms />}
        </>
      )}
    </svg>
  );
}

function Mast({ tip }: { tip: string }) {
  return (
    <>
      <line x1="20" y1="17" x2="20" y2="12.5" stroke={INK} strokeWidth="1.4" />
      <circle cx="20" cy="11.5" r="2.6" fill={tip} stroke={INK} strokeWidth="1.2" />
    </>
  );
}

function CollectorArms() {
  return (
    <>
      {["M9.5 27.5 L5 33.5 L14.5 37.5", "M30.5 27.5 L35 33.5 L25.5 37.5"].map((d) => (
        <g key={d}>
          <path d={d} fill="none" stroke={INK} strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d={d} fill="none" stroke="#C9D1E6" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ))}
      <circle cx="5" cy="33.5" r="1.9" fill="#8C9BC0" stroke={INK} strokeWidth="1.1" />
      <circle cx="35" cy="33.5" r="1.9" fill="#8C9BC0" stroke={INK} strokeWidth="1.1" />
      <circle cx="20" cy="38" r="4" fill="#D9A85E" stroke={INK} strokeWidth="1.2" />
      <circle cx="20" cy="38" r="1.2" fill={INK} />
      <circle cx="15.2" cy="37.6" r="2" fill="#F2B79A" stroke={INK} strokeWidth="1.1" />
      <circle cx="24.8" cy="37.6" r="2" fill="#F2B79A" stroke={INK} strokeWidth="1.1" />
    </>
  );
}

/** デブリの絵(64×64)。kindはmantleのデブリの種類名(DEBRIS_KINDS) */
export function DebrisGlyph({ kind, size }: { kind: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <DebrisShape kind={kind} />
    </svg>
  );
}

function DebrisShape({ kind }: { kind: string }) {
  switch (kind) {
    case "antenna":
      return (
        <>
          <rect x="30" y="34" width="4" height="20" fill="#5B6B93" />
          <rect x="20" y="52" width="24" height="5" rx="2.5" fill="#2B3550" />
          <path d="M10 14 Q32 52 54 14 Z" fill="#C9D1E6" stroke="#2B3550" strokeWidth="2" />
          <line x1="32" y1="31" x2="32" y2="14" stroke="#2B3550" strokeWidth="2" />
          <circle cx="32" cy="12" r="3.5" fill="#F2B79A" />
        </>
      );
    case "battery":
      return (
        <>
          <rect x="14" y="16" width="36" height="40" rx="5" fill="#2B3550" />
          <rect x="24" y="9" width="16" height="8" rx="2" fill="#5B6B93" />
          <path d="M35 22 L24 39 h8 l-4 12 l13 -19 h-8 z" fill="#F2B79A" />
        </>
      );
    case "pod":
      return (
        <>
          <path d="M32 8 C46 8 50 26 50 40 v8 H14 v-8 C14 26 18 8 32 8 Z" fill="#EEF0F5" stroke="#2B3550" strokeWidth="2" />
          <circle cx="32" cy="26" r="7" fill="#5B6B93" stroke="#2B3550" strokeWidth="2" />
          <path d="M16 48 L10 58 M48 48 L54 58" stroke="#2B3550" strokeWidth="3" strokeLinecap="round" />
          <path d="M26 50 l6 9 l6 -9 z" fill="#F2B79A" />
        </>
      );
    case "supply":
      return (
        <>
          <path d="M10 33 l-6 -6 v12 z" fill="#F2B79A" />
          <rect x="10" y="22" width="34" height="22" rx="4" fill="#C9D1E6" stroke="#2B3550" strokeWidth="2" />
          <path d="M44 22 L57 33 L44 44 Z" fill="#EEF0F5" stroke="#2B3550" strokeWidth="2" />
          <rect x="15" y="27" width="9" height="12" fill="#D9A85E" />
          <rect x="27" y="27" width="9" height="12" fill="#D9A85E" />
        </>
      );
    case "solar":
      return (
        <g transform="rotate(-12 32 32)">
          <rect x="5" y="20" width="22" height="24" fill="#2B3550" />
          <rect x="37" y="20" width="22" height="24" fill="#2B3550" />
          <path d="M5 28h22M5 36h22M16 20v24M37 28h22M37 36h22M48 20v24" stroke="#7C95E6" strokeWidth="1.5" />
          <rect x="27" y="30" width="10" height="4" fill="#8C9BC0" />
        </g>
      );
    case "xenon":
      return (
        <>
          <polygon points="50,26 62,32 50,38" fill="#F2B79A" />
          <polygon points="6,20 34,20 52,32 34,44 6,44" fill="#2B3550" />
          <rect x="14" y="20" width="5" height="24" fill="#5B6B93" />
          <rect x="24" y="20" width="5" height="24" fill="#5B6B93" />
        </>
      );
    case "suit":
      return (
        <>
          <rect x="12" y="30" width="8" height="18" rx="4" fill="#8C9BC0" />
          <rect x="44" y="30" width="8" height="18" rx="4" fill="#8C9BC0" />
          <rect x="18" y="28" width="28" height="24" rx="9" fill="#EEF0F5" />
          <rect x="22" y="48" width="8" height="12" rx="3" fill="#8C9BC0" />
          <rect x="34" y="48" width="8" height="12" rx="3" fill="#8C9BC0" />
          <circle cx="32" cy="20" r="12" fill="#EEF0F5" />
          <ellipse cx="32" cy="20" rx="8" ry="6.5" fill="#2B3550" />
          <rect x="26" y="34" width="12" height="7" rx="2" fill="#5B6B93" />
        </>
      );
    case "record":
      return (
        <>
          <circle cx="32" cy="32" r="24" fill="#D9A85E" />
          <circle cx="32" cy="32" r="16" fill="#C18F4A" />
          <circle cx="32" cy="32" r="9" fill="#D9A85E" />
          <circle cx="32" cy="32" r="3" fill="#2B3550" />
          <rect x="30" y="9" width="4" height="5" fill="#2B3550" />
          <rect x="50" y="30" width="5" height="4" fill="#2B3550" />
        </>
      );
    case "bolt":
      return (
        <>
          <path d="M20 10 h24 l6 10 -6 10 h-24 l-6 -10 z" fill="#8C9BC0" stroke="#2B3550" strokeWidth="2" />
          <rect x="27" y="30" width="10" height="26" fill="#5B6B93" stroke="#2B3550" strokeWidth="2" />
          <path d="M27 37 h10 M27 43 h10 M27 49 h10" stroke="#2B3550" strokeWidth="1.5" />
        </>
      );
    case "tire":
      return (
        <>
          <circle cx="32" cy="32" r="23" fill="#2B3550" />
          <circle cx="32" cy="32" r="12" fill="#8C9BC0" />
          <circle cx="32" cy="32" r="4" fill="#2B3550" />
          <path
            d="M32 9 v6 M32 49 v6 M9 32 h6 M49 32 h6 M16 16 l4 4 M44 44 l4 4 M48 16 l-4 4 M16 48 l4 -4"
            stroke="#5B6B93"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </>
      );
    case "arm":
      return (
        <>
          <rect x="8" y="50" width="22" height="8" rx="2" fill="#2B3550" />
          <path
            d="M19 50 L24 30 L44 20"
            stroke="#8C9BC0"
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <circle cx="24" cy="30" r="5" fill="#5B6B93" />
          <path d="M46 19 l9 -7 M46 21 l9 7" stroke="#2B3550" strokeWidth="4" strokeLinecap="round" />
          <circle cx="44" cy="20" r="4" fill="#F2B79A" />
        </>
      );
    case "wrench":
      return (
        <g transform="rotate(-45 32 32)">
          <rect x="28" y="24" width="8" height="32" rx="3" fill="#8C9BC0" stroke="#2B3550" strokeWidth="2" />
          <path d="M20 8 h24 v14 h-24 z" fill="#C9D1E6" stroke="#2B3550" strokeWidth="2" />
          <rect x="27" y="8" width="10" height="8" fill="#DDE2EE" />
          <rect x="38" y="22" width="4" height="6" fill="#5B6B93" />
        </g>
      );
    case "ratchet":
      return (
        <g transform="rotate(-45 32 32)">
          <rect x="28" y="27" width="8" height="31" rx="3.5" fill="#8C9BC0" stroke="#2B3550" strokeWidth="2" />
          <rect x="28" y="44" width="8" height="12" rx="3" fill="#2B3550" />
          <circle cx="32" cy="19" r="11" fill="#C9D1E6" stroke="#2B3550" strokeWidth="2" />
          <circle cx="32" cy="19" r="5" fill="#DDE2EE" stroke="#2B3550" strokeWidth="2" />
          <rect x="29.5" y="16.5" width="5" height="5" fill="#2B3550" />
          <path d="M38 25 l5 3" stroke="#F2B79A" strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case "hammer":
      return (
        <g transform="rotate(-20 32 32)">
          <rect x="29" y="24" width="7" height="34" rx="2" fill="#C18F4A" stroke="#2B3550" strokeWidth="2" />
          <rect x="14" y="10" width="36" height="15" rx="3" fill="#5B6B93" stroke="#2B3550" strokeWidth="2" />
        </g>
      );
    default:
      return null;
  }
}

/** 自機(Pod)のドット絵。1文字=1ドットで、"."は透明 */
const SHIP_ROWS = [
  ".........PP.........",
  ".........LL.........",
  ".........WW.........",
  ".......WWWWWW.......",
  "......WWWWWWWW......",
  ".....WBWWBBWWBW.....",
  ".....WWWWWWWWWW.....",
  "SSSSSSSSSSSSSSSSSSSS",
  "..GGGGGGGGGGGGGGGG..",
  "....DDDDDDDDDDDD....",
  "......DDDDDDDD......",
];
const SHIP_COLORS: Record<string, string> = {
  P: "#F2B79A",
  L: "#C9D1E6",
  W: "#EEF0F5",
  B: "#7C95E6",
  S: "#9FB3F0",
  G: "#8C9BC0",
  D: "#2B3550",
};
const SHIP_DOTS = SHIP_ROWS.flatMap((row, y) =>
  [...row].flatMap((ch, x) => (SHIP_COLORS[ch] ? [{ x, y, fill: SHIP_COLORS[ch] }] : [])),
);

/** 自機のドット絵。dotは1ドットの大きさ(px) */
export function PixelShip({ dot }: { dot: number }) {
  const w = SHIP_ROWS[0].length;
  const h = SHIP_ROWS.length;
  return (
    <svg
      width={w * dot}
      height={h * dot}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      className="block"
      aria-hidden="true"
    >
      {SHIP_DOTS.map(({ x, y, fill }) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={fill} />
      ))}
    </svg>
  );
}

const STAR_COLORS = ["#9FB3F0", "#D9A85E", "#FFFFFF", "#F2B79A", "#C9D1E6"];
const STAR_SIZES = [3, 3, 3, 4, 6];
const STAR_OPACITIES = [0.45, 0.7, 1];

/** 毎回同じ並びになるよう、乱数は種つきで作る(描画のたびに星が動かないように) */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const STARS = (() => {
  const rand = seeded(24);
  return Array.from({ length: 120 }, (_, i) => ({
    x: Math.floor(rand() * 1800),
    y: Math.floor(rand() * 965),
    size: STAR_SIZES[Math.floor(rand() * STAR_SIZES.length)],
    fill: STAR_COLORS[Math.floor(rand() * STAR_COLORS.length)],
    opacity: STAR_OPACITIES[Math.floor(rand() * STAR_OPACITIES.length)],
    // 4つに1つだけ瞬かせる
    twinkleDelay: i % 4 === 0 ? `${((i / 4) % 3) * 0.8}s` : undefined,
  }));
})();

/** 背景の星。width×heightの範囲にばらまく */
export function Starfield({ width, height }: { width: number; height: number }) {
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      shapeRendering="crispEdges"
      className="pointer-events-none absolute inset-0"
      aria-hidden="true"
    >
      {STARS.map((star) => (
        <rect
          key={`${star.x}-${star.y}`}
          x={star.x}
          y={star.y}
          width={star.size}
          height={star.size}
          fill={star.fill}
          opacity={star.opacity}
          style={
            star.twinkleDelay
              ? { animation: `result-twinkle 2.4s steps(2) ${star.twinkleDelay} infinite` }
              : undefined
          }
        />
      ))}
    </svg>
  );
}

/** OCFのロゴ */
export function OcfLogo({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" aria-label="OCF">
      <circle cx="50" cy="50" r="36" stroke={color} strokeWidth="13" strokeDasharray="204 22.2" transform="rotate(167 50 50)" />
      <line x1="50" y1="50" x2="91" y2="26" stroke={color} strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="50" cy="50" r="7.5" fill={color} />
      <circle cx="35.3" cy="58.5" r="4.2" fill={color} />
      <circle cx="26.6" cy="63.5" r="2.8" fill={color} />
      <circle cx="19.7" cy="67.5" r="1.8" fill={color} />
    </svg>
  );
}
