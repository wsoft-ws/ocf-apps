import scratchesUrl from "../../assets/meteor-scratches.jpg";
import { PostDrawing } from "./item-icons";

/** 防犯カメラ 4F-02 の1コマ */
export function CameraFrame() {
  return (
    <svg viewBox="0 0 320 150" className="fill-width record-art" role="img" aria-label="防犯カメラの1コマ">
      <rect width="320" height="150" fill="#2E2A2B" />
      <rect x="20" y="30" width="80" height="90" fill="#3E3A3C" />
      <rect x="220" y="40" width="80" height="80" fill="#3E3A3C" />
      <rect x="120" y="50" width="70" height="60" fill="#4A4547" stroke="#6A6264" />
      <rect y="120" width="320" height="30" fill="#433E40" />
      <ellipse cx="168" cy="122" rx="16" ry="12" fill="#F4E6D8" opacity="0.55" />
      <ellipse cx="160" cy="124" rx="26" ry="8" fill="#F4E6D8" opacity="0.18" />
      <text x="10" y="18" fontSize="11" fill="#F2C89B" fontFamily="Outfit, sans-serif">
        CAM 4F-02  FRI 01:09:14
      </text>
      <circle cx="306" cy="13" r="4" fill="#E8742A" />
    </svg>
  );
}

const NIGHTS = [
  { label: "月の夜", x: 66.9, band: 34.0 },
  { label: "火の夜", x: 132.7 },
  { label: "水の夜", x: 198.4, band: 165.6 },
  { label: "木の夜", x: 264.2 },
  { label: "金の夜", x: 330.0, band: 297.1 },
];

/** 保管ケースの重さセンサーのグラフ */
export function WeightGraph() {
  return (
    <svg
      viewBox="0 0 340 190"
      className="fill-width"
      fontFamily="Zen Maru Gothic, sans-serif"
      role="img"
      aria-label="重さセンサーのグラフ。月・水・金の夜だけ、深夜1時ごろに約40kg軽くなり、明け方に戻る"
    >
      <rect width="340" height="190" fill="#FFFFFF" />
      {NIGHTS.map(({ label, x, band }) => (
        <g key={label}>
          {band !== undefined && <rect x={band} y="22" width="65.8" height="128" fill="#F7F2EC" />}
          <text x={x} y="166" textAnchor="middle" fontSize="12" fontWeight="700" fill="#3E3836">
            {label}
          </text>
        </g>
      ))}
      <path d="M34 52 H330" stroke="#C9B9AC" strokeDasharray="3 4" />
      <text x="30" y="56" textAnchor="end" fontSize="10" fill="#6E625C">
        通常
      </text>
      <text x="30" y="122" textAnchor="end" fontSize="10" fill="#C2410C">
        −40kg
      </text>
      <path
        d="M34.0 52 L52.4 52 L54.0 118 L65.8 118 L67.4 52 L183.9 52 L185.6 118 L197.3 118 L199.0 52 L315.5 52 L317.1 118 L328.9 118 L330.5 52 L330.0 52"
        fill="none"
        stroke="#E8742A"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {[59.5, 191.0, 322.6].map((x) => (
        <text key={x} x={x} y="136" textAnchor="middle" fontSize="10" fontFamily="Outfit, sans-serif" fill="#6E625C">
          01:00〜
        </text>
      ))}
      <text x="34" y="13" fontSize="11" fontWeight="700" fill="#6E625C">
        隕石の重さ（保管ケース）
      </text>
    </svg>
  );
}

const SCRATCHES = [
  "M132 58 v12",
  "M139 58 v12",
  "M146 48 v30",
  "M153 58 v12",
  "M168 58 v12",
  "M175 58 v12",
  "M182 58 v12",
  "M189 48 v30",
  "M204 58 v12",
  "M211 58 v12",
  "M218 48 v30",
  "M225 48 v30",
  "M240 48 v30",
  "M247 58 v12",
  "M254 48 v30",
  "M261 48 v30",
];

/** 写真の撮影位置(隕石の保管ケースの、内側の奥の壁) */
export function CaseDiagram() {
  const ink = "#3E3836";
  return (
    <svg viewBox="0 0 340 150" className="fill-width" role="img" aria-label="写真の撮影位置。隕石の保管ケースを開けた、内側の奥の壁">
      <rect width="340" height="150" rx="10" fill="#F3EEE8" />
      <path d="M70 40 L210 40 L250 20 L110 20 Z" fill="#D9CFC6" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      <path d="M210 40 L250 20 L250 108 L210 128 Z" fill="#C9BDB2" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      <path d="M110 20 L250 20 L250 108 L110 108 Z" fill="#8A8285" stroke={ink} strokeWidth="2" />
      <g stroke="#EFE3D6" strokeWidth="2" strokeLinecap="round">
        {SCRATCHES.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <rect x="110" y="20" width="140" height="88" fill="none" stroke="#E8742A" strokeWidth="3" strokeDasharray="6 4" />
      <path d="M70 40 L110 20 L110 108 L70 128 Z" fill="#B3A79D" opacity="0.55" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      <path d="M70 128 L210 128 L250 108 L110 108 Z" fill="#B9ADA2" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      <path d="M118 112 C112 100 126 92 150 92 C176 92 192 100 186 114 Z" fill="#6A6264" stroke={ink} strokeWidth="2" />
      <path d="M210 128 L226 146 M210 40 L196 10" stroke={ink} strokeWidth="2" />
      <text x="258" y="56" fontSize="12" fontWeight="700" fill="#C2410C">
        写真はここ
      </text>
      <text x="258" y="72" fontSize="11" fill={ink}>
        ケースの内側の
      </text>
      <text x="258" y="86" fontSize="11" fill={ink}>
        奥の壁
      </text>
      <text x="128" y="140" fontSize="11" fill={ink}>
        隕石
      </text>
      <text x="14" y="86" fontSize="11" fill={ink}>
        保管ケース
      </text>
      <text x="14" y="100" fontSize="11" fill={ink}>
        （S101）
      </text>
    </svg>
  );
}

export function ScratchesPhoto({ rounded = false }: { rounded?: boolean }) {
  return (
    <img
      src={scratchesUrl}
      alt="ケースの内側の写真。長い傷と短い傷が4本ずつ4組"
      className={rounded ? "fill-width record-art" : "fill-width"}
      draggable={false}
    />
  );
}

export type ViewerItem = "cam" | "weight" | "scratch" | "post";

export function ViewerArt({ item, people }: { item: ViewerItem; people?: number }) {
  switch (item) {
    case "cam":
      return <CameraFrame />;
    case "weight":
      return <WeightGraph />;
    case "scratch":
      return <ScratchesPhoto />;
    case "post":
      return (
        <div className="viewer__note">
          <PostDrawing people={people} />
        </div>
      );
  }
}
