import type { FloorKey } from "../../data/floor-map";

/** Hiveのヘッダー(390×210)。夕方の窓辺の給湯スペース */
export function BreakRoomArt() {
  return (
    <svg viewBox="0 0 390 210">
      <rect width="390" height="210" fill="#E3D0C2" />
      <rect x="210" y="60" width="150" height="96" fill="#8A7B75" />
      <rect x="216" y="66" width="138" height="28" fill="#E9DCCF" />
      <rect x="216" y="94" width="138" height="20" fill="#DCC3B4" />
      <rect x="216" y="114" width="138" height="18" fill="#D2B6A8" />
      <rect x="216" y="132" width="138" height="18" fill="#9C8C85" />
      <circle cx="310" cy="96" r="9" fill="#F4E6D8" />
      <rect x="283" y="66" width="4" height="84" fill="#8A7B75" />
      <rect x="0" y="176" width="390" height="34" fill="#9C8C85" />
      <rect x="0" y="170" width="390" height="8" fill="#8A7B75" />
      <rect x="40" y="144" width="20" height="26" rx="3" fill="#3E3836" />
      <path d="M60 150 h6 a5 5 0 0 1 0 10 h-6" fill="none" stroke="#3E3836" strokeWidth="3" />
      <rect x="80" y="148" width="18" height="22" rx="3" fill="#E8742A" />
      <rect x="116" y="146" width="18" height="24" rx="3" fill="#FBF8F4" />
      <path className="steam" d="M46 138 q4 -6 0 -12 q-4 -6 0 -12" stroke="#FBF8F4" strokeWidth="2" fill="none" />
      <path className="steam steam--late" d="M88 140 q4 -6 0 -12" stroke="#FBF8F4" strokeWidth="2" fill="none" />
      <g transform="translate(36 10)">
        <rect x="152" y="130" width="22" height="30" rx="4" fill="#6A6264" />
        <circle cx="163" cy="124" r="11" fill="#7FA39A" />
        <circle cx="155" cy="119" r="7" fill="#6E9289" />
      </g>
    </svg>
  );
}

/** 台帳のヘッダー(390×230)。棚の空きが点線で描かれている */
export function ShelfArt() {
  const gap = { fill: "none", stroke: "#E8742A", strokeWidth: 2, strokeDasharray: "4 4" } as const;
  return (
    <svg viewBox="0 0 390 230">
      <rect width="390" height="230" fill="#DCC3B4" />
      <rect width="390" height="44" fill="#D2B6A8" />
      <path d="M190 0 L210 0 L270 230 L130 230 Z" fill="#F4E6D8" opacity="0.28" />
      {/* 見出しが大きくなったぶん、棚を下にずらす */}
      <g transform="translate(0 56)">
      <rect x="20" y="96" width="6" height="134" fill="#8A7B75" />
      <rect x="364" y="96" width="6" height="134" fill="#8A7B75" />
      <rect x="20" y="140" width="350" height="7" fill="#8A7B75" />
      <rect x="20" y="200" width="350" height="7" fill="#8A7B75" />
      <circle cx="270" cy="124" r="15" {...gap} />
      <circle cx="310" cy="124" r="15" {...gap} />
      <rect x="332" y="112" width="28" height="28" fill="#B48C68" />
      <rect x="36" y="172" width="52" height="28" fill="#B48C68" />
      <rect x="96" y="164" width="30" height="36" fill="#C9A27E" />
      <rect x="140" y="180" width="56" height="20" rx="3" {...gap} />
      <path d="M210 200 V188 a13 13 0 0 1 26 0 V200 Z" fill="#FBF8F4" />
      <path d="M215 188 a8 6 0 0 1 16 0 v3 a8 4 0 0 1 -16 0 z" fill="#3E3836" />
      <rect x="252" y="170" width="40" height="30" fill="#9C8C85" />
      <rect x="300" y="178" width="58" height="22" fill="#C9A27E" />
      </g>
    </svg>
  );
}

/** 台帳詳細のヘッダー(390×270)。空いた台座にスポットライト */
export function EmptyPedestalArt() {
  return (
    <svg viewBox="0 0 390 270">
      <rect width="390" height="270" fill="#DCC3B4" />
      <rect width="390" height="60" fill="#D2B6A8" />
      <path d="M150 0 L240 0 L330 270 L60 270 Z" fill="#F4E6D8" opacity="0.35" />
      <rect x="0" y="196" width="390" height="16" fill="#8A7B75" />
      <rect x="0" y="212" width="390" height="58" fill="#9C8C85" />
      <rect x="20" y="140" width="52" height="56" fill="#C9A27E" />
      <rect x="300" y="150" width="70" height="46" fill="#B48C68" />
      <ellipse cx="190" cy="193" rx="60" ry="6" fill="#C9B0A2" />
      <ellipse cx="190" cy="193" rx="52" ry="4" fill="#DCC3B4" />
      <circle cx="190" cy="138" r="52" fill="none" stroke="#E8742A" strokeWidth="2" strokeDasharray="5 6" />
      <rect x="166" y="200" width="48" height="10" rx="2" fill="#FBF8F4" />
    </svg>
  );
}

/** 見取り図のヘッダー(390×250)。基地の断面で、選んでいる階の窓だけ明かりがつく */
export function BuildingArt({ floor }: { floor: FloorKey }) {
  const band = (key: FloorKey) => (key === floor ? "#F2C89B" : "#6A6264");
  return (
    <svg viewBox="0 0 390 250">
      <rect width="390" height="80" fill="#E9DCCF" />
      <rect y="80" width="390" height="60" fill="#E3D0C2" />
      <rect y="140" width="390" height="110" fill="#DCC3B4" />
      <circle cx="160" cy="72" r="12" fill="#F4E6D8" />
      <rect x="220" y="62" width="140" height="128" fill="#4A4547" />
      <rect x="228" y="70" width="124" height="18" fill={band("5")} />
      <rect x="228" y="94" width="124" height="18" fill={band("4")} />
      <rect x="228" y="118" width="124" height="18" fill={band("3")} />
      <rect x="228" y="142" width="124" height="18" fill={band("2")} />
      <rect x="228" y="166" width="124" height="18" fill={band("1")} />
      <rect y="190" width="390" height="60" fill="#8A7B75" />
      <rect x="236" y="197" width="108" height="30" fill="#5E5456" />
      <rect x="242" y="202" width="96" height="18" fill={band("B1")} />
      <rect y="190" width="390" height="3" fill="#5E5456" />
    </svg>
  );
}
