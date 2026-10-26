import type { PodIconId } from "../../data/pod-icons";

const INK = "#1B2238";

type Palette = { body: string; rim: string; tip?: string };

const PALETTE: Partial<Record<PodIconId, Palette>> = {
  std: { body: "#EEF0F5", rim: "#8C9BC0", tip: "#F2B79A" },
  blue: { body: "#7C95E6", rim: "#C9D1E6", tip: "#F2B79A" },
  peach: { body: "#F2B79A", rim: "#8C9BC0", tip: "#EEF0F5" },
  night: { body: "#2B3550", rim: "#C9D1E6", tip: "#D9A85E" },
  star: { body: "#EEF0F5", rim: "#8C9BC0", tip: "#D9A85E" },
  ears: { body: "#EEF0F5", rim: "#8C9BC0" },
  antenna: { body: "#C9D1E6", rim: "#8C9BC0" },
  helm: { body: "#EEF0F5", rim: "#8C9BC0" },
  crown: { body: "#2B3550", rim: "#D9A85E" },
};

/** ランキングやPod設定に出すPodのアイコン。色違いと飾り(リング・耳・アンテナなど)で10種類 */
export function PodIcon({ icon, size }: { icon: PodIconId; size: number }) {
  const p = PALETTE[icon];
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className="pod-icon" aria-hidden="true">
      {icon === "ring" ? (
        <>
          <ellipse cx="20" cy="24" rx="19" ry="5" fill="none" stroke={INK} strokeWidth="3.4" transform="rotate(-14 20 24)" />
          <ellipse cx="20" cy="24" rx="19" ry="5" fill="none" stroke="#D9A85E" strokeWidth="2" transform="rotate(-14 20 24)" />
          <ellipse cx="20" cy="25" rx="12" ry="8" fill="#EEF0F5" stroke={INK} strokeWidth="2" />
          <Mast tip="#7C95E6" />
        </>
      ) : (
        <>
          {icon === "ears" && (
            <path
              d="M11 19 L12 10 L18 16 Z M29 19 L28 10 L22 16 Z"
              fill="#EEF0F5"
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          )}
          {icon === "antenna" && (
            <>
              <path d="M15 17 L11 7 M25 17 L29 7" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
              <circle cx="11" cy="7" r="2.4" fill="#F2B79A" stroke={INK} strokeWidth="1.2" />
              <circle cx="29" cy="7" r="2.4" fill="#F2B79A" stroke={INK} strokeWidth="1.2" />
            </>
          )}
          {icon === "helm" && (
            <>
              <path d="M9 23 V18 a11 11 0 0 1 22 0 V23 Z" fill="#FFFFFF" stroke={INK} strokeWidth="1.6" />
              <path d="M13 19 a7 6 0 0 1 14 0 v2 a7 3 0 0 1 -14 0 z" fill="#2B3550" />
            </>
          )}
          {icon === "crown" && (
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
          {icon === "star" && (
            <path
              d="M20 18.5 l1.6 3.2 3.5 .5 -2.5 2.4 .6 3.4 -3.2 -1.7 -3.2 1.7 .6 -3.4 -2.5 -2.4 3.5 -.5 z"
              fill="#D9A85E"
              stroke={INK}
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
          )}
          {p?.tip && <Mast tip={p.tip} />}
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

export function LockIcon({ size, color = INK }: { size: number; color?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2.4"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <rect x="5" y="11" width="14" height="10" rx="2" fill={color === INK ? "#FFFFFF" : "none"} />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
