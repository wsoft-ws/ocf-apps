import type { LedgerIcon } from "../../data/inventory";

/** 台帳の品目アイコン。現物なしの品目は輪郭だけ薄く描く */
export function LedgerGlyph({ icon }: { icon: LedgerIcon }) {
  switch (icon) {
    case "telescope":
      return (
        <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
          <polygon points="28,40 20,58 24,58 31,44" fill="#8A7B75" />
          <polygon points="32,40 40,58 44,58 35,42" fill="#8A7B75" />
          <polygon points="8,40 46,18 52,28 14,50" fill="#3E3836" />
          <circle cx="50" cy="22" r="7" fill="#FBF8F4" />
          <circle cx="50" cy="22" r="3" fill="#E8742A" />
        </svg>
      );
    case "suit":
      return (
        <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
          <rect x="12" y="30" width="8" height="18" rx="4" fill="#C9B9AC" />
          <rect x="44" y="30" width="8" height="18" rx="4" fill="#C9B9AC" />
          <rect x="18" y="28" width="28" height="24" rx="9" fill="#FBF8F4" />
          <rect x="22" y="48" width="8" height="12" rx="3" fill="#C9B9AC" />
          <rect x="34" y="48" width="8" height="12" rx="3" fill="#C9B9AC" />
          <circle cx="32" cy="20" r="12" fill="#FBF8F4" />
          <ellipse cx="32" cy="20" rx="8" ry="6.5" fill="#3E3836" />
        </svg>
      );
    case "tools":
      return (
        <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
          <rect x="8" y="26" width="48" height="26" rx="4" fill="#C9A27E" />
          <rect x="8" y="26" width="48" height="7" fill="#B48C68" />
          <path d="M24 26 v-8 h16 v8" fill="none" stroke="#3E3836" strokeWidth="4" />
          <rect x="28" y="36" width="8" height="6" rx="1" fill="#3E3836" />
        </svg>
      );
    case "engine":
      return (
        <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
          <polygon points="50,26 62,32 50,38" fill="#E8742A" />
          <polygon points="6,20 34,20 52,32 34,44 6,44" fill="#3E3836" />
          <rect x="14" y="20" width="5" height="24" fill="#8A7B75" />
          <rect x="24" y="20" width="5" height="24" fill="#8A7B75" />
        </svg>
      );
    case "helmet":
      return (
        <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M12 52 V36 a20 20 0 0 1 40 0 V52 Z" fill="#FBF8F4" />
          <rect x="12" y="48" width="40" height="6" rx="2" fill="#C9B9AC" />
          <path d="M18 36 a14 11 0 0 1 28 0 v4 a14 7 0 0 1 -28 0 z" fill="#3E3836" />
          <ellipse cx="25" cy="33" rx="3" ry="2" fill="#8A7B75" />
        </svg>
      );
    case "disc-receiver":
      return (
        <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="22" fill="#F2E6DA" />
          <circle cx="32" cy="32" r="12" fill="#FBF8F4" />
        </svg>
      );
    case "disc-recorder":
      return (
        <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="22" fill="#F2E6DA" />
          <rect x="20" y="30" width="24" height="4" fill="#FBF8F4" />
        </svg>
      );
    case "sheet":
      return (
        <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M6 18 q13 -8 26 0 t26 0 v28 q-13 -8 -26 0 t-26 0 z" fill="#F2E6DA" />
        </svg>
      );
  }
}
