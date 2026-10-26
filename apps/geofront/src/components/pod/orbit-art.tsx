const STAR = "#C9D1E6";

/** ミッション・コレクションのヘッダー(390×230)。軌道上にデブリが漂う */
export function OrbitDebrisArt({ variant }: { variant: "mission" | "collection" }) {
  return (
    <svg viewBox="0 0 390 230">
      <rect width="390" height="80" fill="#1E2640" />
      <rect y="80" width="390" height="70" fill="#232C4A" />
      <rect y="150" width="390" height="80" fill="#29335A" />
      {variant === "mission" ? (
        <>
          <circle cx="60" cy="110" r="1.2" fill={STAR} />
          <circle cx="200" cy="96" r="1" fill={STAR} />
          <circle cx="250" cy="150" r="1.3" fill={STAR} />
          <circle cx="110" cy="170" r="1" fill={STAR} />
          {/* 母船の舳先。見出しが大きくなったぶん下にずらす */}
          <g transform="translate(0 64)">
            <path d="M300 110 L390 86 L390 230 L320 216 L290 170 Z" fill="#3A4570" />
            <rect x="330" y="140" width="60" height="10" fill="#56688F" />
            <circle cx="350" cy="180" r="10" fill="#F2B79A" />
            <circle cx="350" cy="180" r="5" fill="#EEF0F5" />
          </g>
          <polygon points="150,150 168,144 176,160 164,172 148,166" fill="#56688F" />
          <polygon points="220,186 232,182 238,194 228,202 218,198" fill="#6476A3" />
          <polygon points="96,176 104,172 110,180 102,186" fill="#8C9BC0" />
          <g transform="translate(200 140) rotate(20)">
            <rect x="-14" y="-4" width="28" height="8" fill="#8C9BC0" />
            <rect x="-30" y="-10" width="14" height="20" fill="#56688F" />
            <rect x="16" y="-10" width="14" height="20" fill="#56688F" />
          </g>
        </>
      ) : (
        <>
          <circle cx="80" cy="120" r="1.2" fill={STAR} />
          <circle cx="180" cy="100" r="1.3" fill={STAR} />
          <circle cx="350" cy="110" r="1" fill={STAR} />
          <g transform="translate(262 186) rotate(-18)">
            <circle r="20" fill="#D9A85E" />
            <circle r="13" fill="#C18F4A" />
            <circle r="7" fill="#D9A85E" />
            <circle r="2.5" fill="#2B3550" />
          </g>
          <g transform="translate(330 176) rotate(12)">
            <path d="M-14 8 V0 a14 14 0 0 1 28 0 V8 Z" fill="#C9D1E6" />
            <path d="M-10 0 a10 8 0 0 1 20 0 v3 a10 5 0 0 1 -20 0 z" fill="#3A4570" />
          </g>
          <g transform="translate(190 182) rotate(30)">
            <rect x="-12" y="-3" width="24" height="6" rx="3" fill="#56688F" />
            <circle cx="12" cy="-4" r="6" fill="#56688F" />
          </g>
        </>
      )}
    </svg>
  );
}

/** ランキングのヘッダー(390×220)。3機のPodが漂う */
export function RankingArt() {
  return (
    <svg viewBox="0 0 390 220">
      <rect width="390" height="80" fill="#1E2640" />
      <rect y="80" width="390" height="70" fill="#232C4A" />
      <rect y="150" width="390" height="70" fill="#29335A" />
      <circle cx="40" cy="120" r="1.2" fill={STAR} />
      <circle cx="170" cy="100" r="1" fill={STAR} />
      <circle cx="236" cy="70" r="1.3" fill={STAR} />
      <circle cx="120" cy="160" r="1" fill={STAR} />
      <circle cx="372" cy="60" r="1" fill={STAR} />
      <g transform="translate(14 58)">
      <g className="drift" style={{ animationDuration: "3s" }}>
        <ellipse cx="282" cy="112" rx="10" ry="6" fill="#EEF0F5" />
        <ellipse cx="282" cy="112" rx="15" ry="2.2" fill="#8C9BC0" />
        <circle cx="282" cy="103" r="2" fill="#C9D1E6" />
      </g>
      <g className="drift" style={{ animationDuration: "3.4s" }}>
        <ellipse cx="306" cy="92" rx="11" ry="7" fill="#EEF0F5" />
        <ellipse cx="306" cy="92" rx="17" ry="2.5" fill="#8C9BC0" />
        <circle cx="306" cy="82" r="2.2" fill="#D9A85E" />
      </g>
      <g className="drift" style={{ animationDuration: "2.8s" }}>
        <ellipse cx="330" cy="124" rx="10" ry="6" fill="#EEF0F5" />
        <ellipse cx="330" cy="124" rx="15" ry="2.2" fill="#8C9BC0" />
        <circle cx="330" cy="115" r="2" fill="#C18F4A" />
      </g>
      </g>
    </svg>
  );
}
