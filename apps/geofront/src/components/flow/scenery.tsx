const STAR = "#C9D1E6";

/**
 * 軌道(上)から地上(下)までを1枚に描いた縦長の風景。
 * 幅390・高さ2710の座標系で、表示位置はstyles.cssの.scenery-stripが決める。
 */
export function Scenery() {
  return (
    <div className="scenery-clip" aria-hidden="true">
      <div className="scenery-strip">
        <svg viewBox="0 0 390 2710">
          <rect y="0" width="390" height="300" fill="#161C31" />
          <rect y="300" width="390" height="260" fill="#1A2138" />
          <Stars
            points={[
              [60, 80, 1.3],
              [190, 40, 1],
              [330, 120, 1.5],
              [110, 230, 1],
              [270, 300, 1.2],
              [30, 390, 1],
              [350, 440, 1.1],
              [170, 500, 1],
            ]}
          />
          {/* 月 */}
          <circle cx="300" cy="200" r="26" fill="#29335A" />
          <circle cx="292" cy="194" r="26" fill="#161C31" />

          <g transform="translate(0 560)">
            <rect y="0" width="390" height="70" fill="#1E2640" />
            <rect y="70" width="390" height="60" fill="#232C4A" />
            <rect y="130" width="390" height="60" fill="#29335A" />
            <rect y="190" width="390" height="130" fill="#303B63" />
            <Stars
              points={[
                [40, 120, 1.2],
                [140, 150, 1],
                [300, 120, 1.4],
                [355, 170, 1],
                [235, 96, 1],
                [20, 190, 1],
              ]}
            />
            {/* 地球の縁 */}
            <circle cx="195" cy="960" r="740" fill="#F2B79A" />
            <circle cx="195" cy="964" r="738" fill="#C9D1E6" />
            <circle cx="195" cy="972" r="736" fill="#8C9BC0" />
            <circle cx="195" cy="986" r="736" fill="#6476A3" />
            {/* 母船 */}
            <g className="scenery-mothership" transform="translate(246 158)">
              <rect y="6" width="74" height="12" fill="#C9D1E6" />
              <rect x="10" width="30" height="6" fill="#EEF0F5" />
              <path d="M74 6 L92 12 L74 18 Z" fill="#EEF0F5" />
              <rect x="20" y="18" width="4" height="8" fill="#C9D1E6" />
            </g>
            <line
              className="scenery-tether"
              x1="172"
              y1="196"
              x2="244"
              y2="176"
              stroke="#C9D1E6"
              strokeDasharray="2 4"
            />
            {/* Pod設定では母船が右下に寄るので、つなぐ線も別に引く */}
            <line
              className="scenery-tether scenery-tether--setup"
              x1="172"
              y1="198"
              x2="260"
              y2="200"
              stroke="#C9D1E6"
              strokeDasharray="2 4"
            />
            {/* 大気 */}
            <rect y="320" width="390" height="120" fill="#6476A3" />
            <rect y="440" width="390" height="120" fill="#7584AE" />
            <rect y="560" width="390" height="120" fill="#8C97BC" />
            <rect y="680" width="390" height="120" fill="#A7B2CF" />
            <rect y="800" width="390" height="100" fill="#C3C3D3" />
            <rect y="900" width="390" height="100" fill="#D6C9CC" />
            <rect y="1000" width="390" height="120" fill="#E0CEC8" />
            <rect y="1120" width="390" height="180" fill="#E6D3C8" />
            {/* 雲 */}
            <rect x="24" y="760" width="150" height="10" rx="5" fill="#E2E2EC" opacity="0.7" />
            <rect x="216" y="940" width="130" height="10" rx="5" fill="#EFE3DE" opacity="0.75" />
            <rect x="60" y="1080" width="110" height="10" rx="5" fill="#F4E8E2" opacity="0.8" />
            <rect x="230" y="1200" width="96" height="9" rx="4.5" fill="#F4E8E2" opacity="0.8" />
            {/* 夕方の地上 */}
            <rect y="1300" width="390" height="80" fill="#E9DCCF" />
            <rect y="1380" width="390" height="50" fill="#E3D0C2" />
            <rect y="1430" width="390" height="40" fill="#DCC3B4" />
            <rect y="1470" width="390" height="40" fill="#D2B6A8" />
            <rect y="1510" width="390" height="640" fill="#9C8C85" />
            <rect y="1560" width="390" height="590" fill="#8A7B75" />
            <circle cx="352" cy="1404" r="12" fill="#F4E6D8" />
            <Warehouse />
            <rect x="24" y="1514" width="86" height="8" rx="4" fill="#8A7B75" />
            <rect y="1522" width="390" height="4" fill="#5E5456" />
          </g>
        </svg>
      </div>
    </div>
  );
}

function Stars({ points }: { points: [number, number, number][] }) {
  return points.map(([cx, cy, r]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill={STAR} />);
}

/** 在庫管理部の倉庫。窓の明かりは点灯(#F2C89B)と消灯(#6A6264)が混ざる */
function Warehouse() {
  const lit = "#F2C89B";
  const dark = "#6A6264";
  const windows: [number, number, string][] = [
    [58, 166, lit],
    [84, 166, dark],
    [110, 166, lit],
    [136, 166, dark],
    [250, 166, dark],
    [276, 166, lit],
    [302, 166, dark],
    [58, 192, dark],
    [84, 192, lit],
    [276, 192, dark],
    [302, 192, lit],
  ];
  // 座標はヘッダー(390×290)基準。風景の中では地上のヘッダーが y=1300 から始まる
  return (
    <g transform="translate(240 1352) scale(0.44 0.85)">
      <rect x="40" y="150" width="300" height="72" fill="#4A4547" />
      <path d="M40 150 L190 128 L340 150 Z" fill="#3E3A3C" />
      <rect x="300" y="112" width="3" height="38" fill="#3E3A3C" />
      <circle cx="301.5" cy="110" r="3" fill="#E8742A" />
      {windows.map(([x, y, fill]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="16" height="12" fill={fill} />
      ))}
      <rect x="170" y="162" width="60" height="60" fill="#433E40" />
      <rect x="196" y="206" width="8" height="2" fill="#E8742A" />
    </g>
  );
}
