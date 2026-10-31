import type { SceneKind } from "../../data/mistery";

/** チャット⑦の映像の演出 */
export function SceneArt({ scene }: { scene: SceneKind }) {
  return scene === "handover" ? <HandoverScene /> : <PodsScene />;
}

/** 深夜1:00、検疫室のカメラ映像。ケースが内側から開き、レコードが中へ引き込まれる */
function HandoverScene() {
  return (
    <svg viewBox="0 0 320 120" className="scene__art" role="img" aria-label="検疫室のカメラ映像。ケースが内側から開き、レコードが中へ引き込まれる">
      <rect width="320" height="120" fill="#1E1B1C" />
      <rect y="96" width="320" height="24" fill="#2E2A2B" />
      <path d="M100 30 L220 30 L220 96 L100 96 Z" fill="#433E40" stroke="#6A6264" strokeWidth="2" />
      <path d="M220 30 L250 18 L250 86 L220 96 Z" fill="#5A5456" stroke="#6A6264" strokeWidth="2" />
      <path d="M120 92 C114 78 128 66 160 66 C192 66 206 78 200 92 Z" fill="#6A6264" />
      <g className="scene__pull">
        <circle cx="270" cy="70" r="16" fill="#D9A85E" />
        <circle cx="270" cy="70" r="5" fill="#3E3836" />
      </g>
      <text x="10" y="16" fontSize="11" fill="#F2C89B" fontFamily="Outfit, sans-serif">
        CAM 1F-S101  01:00:12
      </text>
      <circle cx="306" cy="12" r="4" fill="#E8742A" className="scene__rec" />
    </svg>
  );
}

const STARS: [number, number][] = [
  [20, 20],
  [90, 60],
  [150, 14],
  [210, 90],
  [300, 30],
  [260, 110],
  [40, 100],
];

/** Podが航路のデブリを回収していき、空いた航路を隕石が方位14へ飛び立つ */
function PodsScene() {
  return (
    <svg viewBox="0 0 320 130" className="scene__art" role="img" aria-label="Pod隊が航路のデブリを回収し、隕石が方位14へ飛び立つ">
      <rect width="320" height="130" fill="#1E2640" />
      {STARS.map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.4" fill="#C9D1E6" />
      ))}
      <path d="M40 120 Q170 90 290 18" stroke="#F2B79A" strokeWidth="2" strokeDasharray="4 6" fill="none" opacity="0.7" />
      <rect x="120" y="96" width="7" height="5" fill="#8C9BC0" transform="rotate(20 120 96)" />
      <rect x="175" y="70" width="7" height="5" fill="#8C9BC0" transform="rotate(-15 175 70)" />
      <rect x="230" y="46" width="7" height="5" fill="#8C9BC0" transform="rotate(30 230 46)" />
      <g className="scene__pull scene__pull--early">
        <g transform="translate(110 86)">
          <ellipse cx="10" cy="7" rx="7" ry="4.5" fill="#EEF0F5" />
          <ellipse cx="10" cy="7" rx="11" ry="2" fill="#8C9BC0" />
        </g>
      </g>
      <g transform="translate(200 52)">
        <ellipse cx="10" cy="7" rx="7" ry="4.5" fill="#EEF0F5" />
        <ellipse cx="10" cy="7" rx="11" ry="2" fill="#8C9BC0" />
      </g>
      <g className="scene__depart">
        <path d="M40 118 C36 108 44 100 56 100 C68 100 74 108 70 116 Z" fill="#6A6264" />
        <path d="M38 118 l-14 6" stroke="#F2B79A" strokeWidth="3" strokeLinecap="round" />
      </g>
      <text x="10" y="16" fontSize="11" fill="#C9D1E6" fontFamily="Outfit, sans-serif">
        ORBIT · BEARING 14
      </text>
    </svg>
  );
}

/** 在庫貸出申請書のアイコン */
export function FormIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M9 11h7M9 15h7M9 7h4" />
    </svg>
  );
}

/** 発進許可証のアイコン(Pod) */
export function PodBadge() {
  return (
    <svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true">
      <ellipse cx="20" cy="25" rx="12" ry="8" fill="#EEF0F5" stroke="#1B2238" strokeWidth="2" />
      <ellipse cx="20" cy="25" rx="18" ry="3.2" fill="#8C9BC0" stroke="#1B2238" strokeWidth="1.5" />
      <line x1="20" y1="17" x2="20" y2="12.5" stroke="#1B2238" strokeWidth="1.4" />
      <circle cx="20" cy="11.5" r="2.6" fill="#F2B79A" stroke="#1B2238" strokeWidth="1.2" />
    </svg>
  );
}
