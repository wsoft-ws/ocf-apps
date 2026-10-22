import type { FloorKey } from "../../data/floor-map";

/**
 * 各階の図面(壁・吹抜・EVなど部屋以外の線画)。デザインの見取り図(ALL-Inv-Map)のSVGをそのままJSXにしたもの。
 * 部屋のボタンはこの上にMapScreenが重ねる。
 */
export function FloorDrawing({ floor }: { floor: FloorKey }) {
  switch (floor) {
    case "B1":
      return (
        <svg aria-hidden="true" width="275" height="131" viewBox="124 858 172 82" fontFamily="Zen Maru Gothic, sans-serif">
          <defs>
            <pattern id="floor-hB1" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="4" stroke="#3E3836" strokeWidth="0.8" />
            </pattern>
            <pattern id="floor-shB1" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <line x1="0" y1="0" x2="0" y2="3" stroke="#B9A99C" strokeWidth="0.5" />
            </pattern>
          </defs>
          <polygon points="130,862 290,862 290,936 130,936" fill="#EDE3D6" />
          <rect x="154" y="878" width="29" height="44" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="185" y="878" width="25" height="44" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="211" y="878" width="39" height="44" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="268" y="870" width="18" height="60" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="272.5" y1="870" x2="272.5" y2="930" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="277.0" y1="870" x2="277.0" y2="930" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="281.5" y1="870" x2="281.5" y2="930" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M270.0 900.0 H283.0 M281.0 898.0 L283.5 900.0 L281.0 902.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="133" y="874" width="13" height="30" fill="#E2D7CA" stroke="#3E3836" strokeWidth="1" />
          <path d="M133 874 L146 904 M146 874 L133 904" stroke="#3E3836" strokeWidth="0.5" />
          <rect x="134.5" y="885.5" width="10" height="7" fill="#E2D7CA" />
          <text x="139.5" y="891.2" textAnchor="middle" fontSize="5.5" fontFamily="Outfit, sans-serif" fontWeight="600" fill="#3E3836">EV</text>
          <polygon points="130,862 290,862 290,936 130,936" fill="none" stroke="#3E3836" strokeWidth="2.6" strokeLinejoin="miter" />
        </svg>
      );
    case "1":
      return (
        <svg aria-hidden="true" width="490" height="250" viewBox="396 792 412 210" fontFamily="Zen Maru Gothic, sans-serif">
          <defs>
            <pattern id="floor-h1" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="4" stroke="#3E3836" strokeWidth="0.8" />
            </pattern>
            <pattern id="floor-sh1" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <line x1="0" y1="0" x2="0" y2="3" stroke="#B9A99C" strokeWidth="0.5" />
            </pattern>
          </defs>
          <rect x="440" y="797" width="365" height="9" fill="url(#floor-h1)" />
          <rect x="805" y="806" width="6" height="194" fill="url(#floor-h1)" />
          <polygon points="455,806 805,806 805,1000 455,1000" fill="#EDE3D6" />
          <polygon points="402,812 455,812 455,868 402,868" fill="#EDE3D6" />
          <path d="M536 862 H700 V970 H558 Q536 970 536 948 Z" fill="#F4ECE2" stroke="#3E3836" strokeWidth="1" />
          <rect x="731" y="922" width="60" height="74" fill="url(#floor-sh1)" stroke="#3E3836" strokeWidth="0.8" />
          <rect x="455" y="960" width="30" height="40" fill="url(#floor-sh1)" stroke="#3E3836" strokeWidth="0.8" />
          <rect x="477" y="818" width="55" height="29" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="532" y="818" width="33" height="29" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="565" y="818" width="33" height="29" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="598" y="818" width="52" height="29" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="650" y="818" width="52" height="29" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="706" y="818" width="24" height="29" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="731" y="815" width="59" height="33" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="676" y="866" width="31" height="49" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="731" y="865" width="59" height="50" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="478" y="862" width="22" height="43" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="478" y1="866.3" x2="500" y2="866.3" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="478" y1="870.6" x2="500" y2="870.6" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="478" y1="874.9" x2="500" y2="874.9" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="478" y1="879.2" x2="500" y2="879.2" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="478" y1="883.5" x2="500" y2="883.5" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="478" y1="887.8" x2="500" y2="887.8" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="478" y1="892.1" x2="500" y2="892.1" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="478" y1="896.4" x2="500" y2="896.4" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="478" y1="900.7" x2="500" y2="900.7" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M489.0 903.0 V865.0 M487.0 867.0 L489.0 864.5 L491.0 867.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="650" y="864" width="20" height="52" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="654.0" y1="864" x2="654.0" y2="916" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="658.0" y1="864" x2="658.0" y2="916" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="662.0" y1="864" x2="662.0" y2="916" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="666.0" y1="864" x2="666.0" y2="916" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M652.0 890.0 H667.0 M665.0 888.0 L667.5 890.0 L665.0 892.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="505" y="868" width="24" height="32" fill="#E2D7CA" stroke="#3E3836" strokeWidth="1" />
          <path d="M505 868 L529 900 M529 868 L505 900" stroke="#3E3836" strokeWidth="0.5" />
          <rect x="512.0" y="880.5" width="10" height="7" fill="#E2D7CA" />
          <text x="517.0" y="886.2" textAnchor="middle" fontSize="5.5" fontFamily="Outfit, sans-serif" fontWeight="600" fill="#3E3836">EV</text>
          <circle cx="422" cy="848" r="9" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="422" y1="848" x2="431.0" y2="848.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="422" y1="848" x2="428.3" y2="854.3" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="422" y1="848" x2="422.0" y2="857.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="422" y1="848" x2="415.7" y2="854.3" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="422" y1="848" x2="413.0" y2="848.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="422" y1="848" x2="415.7" y2="841.7" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="422" y1="848" x2="422.0" y2="839.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="422" y1="848" x2="428.3" y2="841.7" stroke="#3E3836" strokeWidth="0.45" />
          <circle cx="422" cy="848" r="2" fill="#3E3836" />
          <polygon points="455,806 805,806 805,1000 455,1000" fill="none" stroke="#3E3836" strokeWidth="2.6" strokeLinejoin="miter" />
          <polygon points="402,812 455,812 455,868 402,868" fill="none" stroke="#3E3836" strokeWidth="2.6" strokeLinejoin="miter" />
          <line x1="455" y1="912" x2="455" y2="962" stroke="#EDE3D6" strokeWidth="4" />
          <path d="M447 933.0 L453 937.0 L447 941.0" fill="#E8742A" />
          <text x="497" y="940" fontSize="7.3" fontWeight="700" fill="#8A7B75" textAnchor="middle">エントランス</text>
          <text x="672" y="932" fontSize="7.3" fontWeight="700" fill="#8A7B75" textAnchor="middle">搬入口</text>
          <text x="600" y="930" fontSize="7.3" fontWeight="700" fill="#8A7B75" textAnchor="middle">ホール</text>
          <circle cx="470" cy="952" r="6" fill="#E8742A" opacity="0.25" />
          <circle cx="470" cy="952" r="3" fill="#E8742A" stroke="#FFFFFF" strokeWidth="1" />
          <text x="477" y="954.5" fontSize="7.3" fontWeight="700" fill="#C2410C">現在地</text>
        </svg>
      );
    case "2":
      return (
        <svg aria-hidden="true" width="507" height="250" viewBox="366 486 442 218" fontFamily="Zen Maru Gothic, sans-serif">
          <defs>
            <pattern id="floor-h2" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="4" stroke="#3E3836" strokeWidth="0.8" />
            </pattern>
            <pattern id="floor-sh2" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <line x1="0" y1="0" x2="0" y2="3" stroke="#B9A99C" strokeWidth="0.5" />
            </pattern>
          </defs>
          <rect x="450" y="498" width="355" height="8" fill="url(#floor-h2)" />
          <polygon points="462,508 805,508 805,700 462,700" fill="#EDE3D6" />
          <polygon points="372,490 394,490 430,526 462,526 462,612 410,612 410,545" fill="#EDE3D6" />
          <rect x="489" y="568" width="52" height="46" fill="#F8F3ED" stroke="#3E3836" strokeWidth="0.7" strokeDasharray="3 2" />
          <path d="M489 568 L541 614 M541 568 L489 614" stroke="#B9A99C" strokeWidth="0.6" />
          <rect x="504.0" y="586.0" width="22" height="10" fill="#F8F3ED" />
          <text x="515.0" y="594.0" textAnchor="middle" fontSize="7" fill="#8A7B75">吹抜</text>
          <rect x="556" y="570" width="60" height="44" fill="url(#floor-sh2)" stroke="#3E3836" strokeWidth="0.8" />
          <rect x="740" y="626" width="60" height="70" fill="url(#floor-sh2)" stroke="#3E3836" strokeWidth="0.8" />
          <rect x="495" y="525" width="51" height="43" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="546" y="525" width="71" height="43" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="628" y="525" width="29" height="33" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="657" y="525" width="29" height="33" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="686" y="525" width="28" height="33" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="746" y="518" width="54" height="50" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="762" y="573" width="38" height="20" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="740" y="595" width="60" height="23" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="487" y="620" width="30" height="55" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="517" y="620" width="28" height="55" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="545" y="620" width="28" height="55" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="573" y="620" width="27" height="55" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="627" y="633" width="45" height="42" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="672" y="633" width="45" height="42" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="630" y="572" width="28" height="42" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="630" y1="576.2" x2="658" y2="576.2" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="630" y1="580.4" x2="658" y2="580.4" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="630" y1="584.6" x2="658" y2="584.6" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="630" y1="588.8" x2="658" y2="588.8" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="630" y1="593.0" x2="658" y2="593.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="630" y1="597.2" x2="658" y2="597.2" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="630" y1="601.4" x2="658" y2="601.4" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="630" y1="605.6" x2="658" y2="605.6" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="630" y1="609.8" x2="658" y2="609.8" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M644.0 612.0 V575.0 M642.0 577.0 L644.0 574.5 L646.0 577.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="680" y="572" width="20" height="40" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="680" y1="576.0" x2="700" y2="576.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="680" y1="580.0" x2="700" y2="580.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="680" y1="584.0" x2="700" y2="584.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="680" y1="588.0" x2="700" y2="588.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="680" y1="592.0" x2="700" y2="592.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="680" y1="596.0" x2="700" y2="596.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="680" y1="600.0" x2="700" y2="600.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="680" y1="604.0" x2="700" y2="604.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="680" y1="608.0" x2="700" y2="608.0" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M690.0 610.0 V575.0 M688.0 577.0 L690.0 574.5 L692.0 577.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="453" y="525" width="11" height="36" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="453" y1="529.0" x2="464" y2="529.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="453" y1="533.0" x2="464" y2="533.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="453" y1="537.0" x2="464" y2="537.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="453" y1="541.0" x2="464" y2="541.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="453" y1="545.0" x2="464" y2="545.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="453" y1="549.0" x2="464" y2="549.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="453" y1="553.0" x2="464" y2="553.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="453" y1="557.0" x2="464" y2="557.0" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M458.5 559.0 V528.0 M456.5 530.0 L458.5 527.5 L460.5 530.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="453" y="628" width="11" height="47" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="453" y1="632.3" x2="464" y2="632.3" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="453" y1="636.5" x2="464" y2="636.5" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="453" y1="640.8" x2="464" y2="640.8" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="453" y1="645.1" x2="464" y2="645.1" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="453" y1="649.4" x2="464" y2="649.4" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="453" y1="653.6" x2="464" y2="653.6" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="453" y1="657.9" x2="464" y2="657.9" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="453" y1="662.2" x2="464" y2="662.2" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="453" y1="666.5" x2="464" y2="666.5" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="453" y1="670.7" x2="464" y2="670.7" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M458.5 673.0 V631.0 M456.5 633.0 L458.5 630.5 L460.5 633.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="704" y="575" width="20" height="36" fill="#E2D7CA" stroke="#3E3836" strokeWidth="1" />
          <path d="M704 575 L724 611 M724 575 L704 611" stroke="#3E3836" strokeWidth="0.5" />
          <rect x="709.0" y="589.5" width="10" height="7" fill="#E2D7CA" />
          <text x="714.0" y="595.2" textAnchor="middle" fontSize="5.5" fontFamily="Outfit, sans-serif" fontWeight="600" fill="#3E3836">EV</text>
          <circle cx="428" cy="560" r="13" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="428" y1="560" x2="441.0" y2="560.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="428" y1="560" x2="437.1" y2="569.1" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="428" y1="560" x2="428.0" y2="573.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="428" y1="560" x2="418.9" y2="569.1" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="428" y1="560" x2="415.0" y2="560.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="428" y1="560" x2="418.9" y2="550.9" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="428" y1="560" x2="428.0" y2="547.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="428" y1="560" x2="437.1" y2="550.9" stroke="#3E3836" strokeWidth="0.45" />
          <circle cx="428" cy="560" r="2" fill="#3E3836" />
          <polygon points="462,508 805,508 805,700 462,700" fill="none" stroke="#3E3836" strokeWidth="2.6" strokeLinejoin="miter" />
          <polygon points="372,490 394,490 430,526 462,526 462,612 410,612 410,545" fill="none" stroke="#3E3836" strokeWidth="2.6" strokeLinejoin="miter" />
          <text x="398" y="500" fontSize="7.6" fontWeight="700" fill="#8A7B75" textAnchor="start">SITE-25 連絡通路</text>
        </svg>
      );
    case "3":
      return (
        <svg aria-hidden="true" width="460" height="250" viewBox="436 204 372 202" fontFamily="Zen Maru Gothic, sans-serif">
          <defs>
            <pattern id="floor-h3" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="4" stroke="#3E3836" strokeWidth="0.8" />
            </pattern>
            <pattern id="floor-sh3" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <line x1="0" y1="0" x2="0" y2="3" stroke="#B9A99C" strokeWidth="0.5" />
            </pattern>
          </defs>
          <rect x="442" y="206" width="358" height="8" fill="url(#floor-h3)" />
          <rect x="800" y="214" width="6" height="188" fill="url(#floor-h3)" />
          <polygon points="442,214 800,214 800,402 442,402" fill="#EDE3D6" />
          <rect x="478" y="296" width="138" height="43" fill="#F8F3ED" stroke="#3E3836" strokeWidth="0.7" strokeDasharray="3 2" />
          <path d="M478 296 L616 339 M616 296 L478 339" stroke="#B9A99C" strokeWidth="0.6" />
          <rect x="536.0" y="312.5" width="22" height="10" fill="#F8F3ED" />
          <text x="547.0" y="320.5" textAnchor="middle" fontSize="7" fill="#8A7B75">吹抜</text>
          <rect x="720" y="300" width="30" height="40" fill="url(#floor-sh3)" stroke="#3E3836" strokeWidth="0.8" />
          <rect x="730" y="380" width="60" height="20" fill="url(#floor-sh3)" stroke="#3E3836" strokeWidth="0.8" />
          <rect x="476" y="250" width="58" height="43" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="534" y="250" width="56" height="43" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="590" y="250" width="29" height="43" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="619" y="250" width="30" height="43" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="661" y="250" width="22" height="34" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="683" y="250" width="24" height="34" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="735" y="241" width="52" height="50" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="755" y="296" width="32" height="22" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="755" y="318" width="32" height="22" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="478" y="342" width="85" height="57" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="563" y="342" width="57" height="57" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="620" y="342" width="30" height="57" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="661" y="356" width="42" height="20" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="661" y="376" width="21" height="23" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="682" y="376" width="21" height="23" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="618" y="296" width="31" height="42" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="618" y1="300.2" x2="649" y2="300.2" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="618" y1="304.4" x2="649" y2="304.4" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="618" y1="308.6" x2="649" y2="308.6" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="618" y1="312.8" x2="649" y2="312.8" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="618" y1="317.0" x2="649" y2="317.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="618" y1="321.2" x2="649" y2="321.2" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="618" y1="325.4" x2="649" y2="325.4" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="618" y1="329.6" x2="649" y2="329.6" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="618" y1="333.8" x2="649" y2="333.8" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M633.5 336.0 V299.0 M631.5 301.0 L633.5 298.5 L635.5 301.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="663" y="290" width="39" height="50" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="663" y1="294.2" x2="702" y2="294.2" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="663" y1="298.3" x2="702" y2="298.3" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="663" y1="302.5" x2="702" y2="302.5" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="663" y1="306.7" x2="702" y2="306.7" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="663" y1="310.8" x2="702" y2="310.8" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="663" y1="315.0" x2="702" y2="315.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="663" y1="319.2" x2="702" y2="319.2" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="663" y1="323.3" x2="702" y2="323.3" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="663" y1="327.5" x2="702" y2="327.5" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="663" y1="331.7" x2="702" y2="331.7" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="663" y1="335.8" x2="702" y2="335.8" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M682.5 338.0 V293.0 M680.5 295.0 L682.5 292.5 L684.5 295.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="708" y="250" width="10" height="34" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="708" y1="254.2" x2="718" y2="254.2" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="708" y1="258.5" x2="718" y2="258.5" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="708" y1="262.8" x2="718" y2="262.8" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="708" y1="267.0" x2="718" y2="267.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="708" y1="271.2" x2="718" y2="271.2" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="708" y1="275.5" x2="718" y2="275.5" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="708" y1="279.8" x2="718" y2="279.8" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M713.0 282.0 V253.0 M711.0 255.0 L713.0 252.5 L715.0 255.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="445" y="226" width="13" height="36" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="448.2" y1="226" x2="448.2" y2="262" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="451.5" y1="226" x2="451.5" y2="262" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="454.8" y1="226" x2="454.8" y2="262" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M447.0 244.0 H455.0 M453.0 242.0 L455.5 244.0 L453.0 246.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="758" y="352" width="26" height="22" fill="#E2D7CA" stroke="#3E3836" strokeWidth="1" />
          <path d="M758 352 L784 374 M784 352 L758 374" stroke="#3E3836" strokeWidth="0.5" />
          <rect x="766.0" y="359.5" width="10" height="7" fill="#E2D7CA" />
          <text x="771.0" y="365.2" textAnchor="middle" fontSize="5.5" fontFamily="Outfit, sans-serif" fontWeight="600" fill="#3E3836">EV</text>
          <polygon points="442,214 800,214 800,402 442,402" fill="none" stroke="#3E3836" strokeWidth="2.6" strokeLinejoin="miter" />
        </svg>
      );
    case "4":
      return (
        <svg aria-hidden="true" width="427" height="250" viewBox="36 546 352 206" fontFamily="Zen Maru Gothic, sans-serif">
          <defs>
            <pattern id="floor-h4" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="4" stroke="#3E3836" strokeWidth="0.8" />
            </pattern>
            <pattern id="floor-sh4" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <line x1="0" y1="0" x2="0" y2="3" stroke="#B9A99C" strokeWidth="0.5" />
            </pattern>
          </defs>
          <rect x="70" y="549" width="220" height="5" fill="url(#floor-h4)" />
          <polygon points="42,552 385,552 385,748 42,748" fill="#EDE3D6" />
          <rect x="72" y="636" width="196" height="42" fill="#F8F3ED" stroke="#3E3836" strokeWidth="0.7" strokeDasharray="3 2" />
          <path d="M72 636 L268 678 M268 636 L72 678" stroke="#B9A99C" strokeWidth="0.6" />
          <rect x="159.0" y="652.0" width="22" height="10" fill="#F8F3ED" />
          <text x="170.0" y="660.0" textAnchor="middle" fontSize="7" fill="#8A7B75">吹抜</text>
          <rect x="348" y="690" width="34" height="54" fill="url(#floor-sh4)" stroke="#3E3836" strokeWidth="0.8" />
          <rect x="352" y="588" width="30" height="40" fill="url(#floor-sh4)" stroke="#3E3836" strokeWidth="0.8" />
          <rect x="300" y="557" width="23" height="18" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="323" y="557" width="24" height="18" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="347" y="557" width="25" height="18" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="72" y="588" width="56" height="44" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="128" y="588" width="82" height="44" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="210" y="588" width="83" height="44" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="70" y="682" width="30" height="56" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="100" y="682" width="28" height="56" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="128" y="682" width="29" height="56" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="157" y="682" width="28" height="56" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="185" y="682" width="27" height="56" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="212" y="682" width="28" height="56" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="240" y="682" width="29" height="56" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="269" y="682" width="28" height="56" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="296" y="590" width="10" height="40" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="296" y1="594.0" x2="306" y2="594.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="296" y1="598.0" x2="306" y2="598.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="296" y1="602.0" x2="306" y2="602.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="296" y1="606.0" x2="306" y2="606.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="296" y1="610.0" x2="306" y2="610.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="296" y1="614.0" x2="306" y2="614.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="296" y1="618.0" x2="306" y2="618.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="296" y1="622.0" x2="306" y2="622.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="296" y1="626.0" x2="306" y2="626.0" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M301.0 628.0 V593.0 M299.0 595.0 L301.0 592.5 L303.0 595.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="310" y="632" width="42" height="42" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="310" y1="636.2" x2="352" y2="636.2" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="310" y1="640.4" x2="352" y2="640.4" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="310" y1="644.6" x2="352" y2="644.6" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="310" y1="648.8" x2="352" y2="648.8" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="310" y1="653.0" x2="352" y2="653.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="310" y1="657.2" x2="352" y2="657.2" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="310" y1="661.4" x2="352" y2="661.4" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="310" y1="665.6" x2="352" y2="665.6" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="310" y1="669.8" x2="352" y2="669.8" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M331.0 672.0 V635.0 M329.0 637.0 L331.0 634.5 L333.0 637.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="297" y="688" width="11" height="48" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="297" y1="692.0" x2="308" y2="692.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="297" y1="696.0" x2="308" y2="696.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="297" y1="700.0" x2="308" y2="700.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="297" y1="704.0" x2="308" y2="704.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="297" y1="708.0" x2="308" y2="708.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="297" y1="712.0" x2="308" y2="712.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="297" y1="716.0" x2="308" y2="716.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="297" y1="720.0" x2="308" y2="720.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="297" y1="724.0" x2="308" y2="724.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="297" y1="728.0" x2="308" y2="728.0" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="297" y1="732.0" x2="308" y2="732.0" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M302.5 734.0 V691.0 M300.5 693.0 L302.5 690.5 L304.5 693.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="320" y="690" width="24" height="22" fill="#E2D7CA" stroke="#3E3836" strokeWidth="1" />
          <path d="M320 690 L344 712 M344 690 L320 712" stroke="#3E3836" strokeWidth="0.5" />
          <rect x="327.0" y="697.5" width="10" height="7" fill="#E2D7CA" />
          <text x="332.0" y="703.2" textAnchor="middle" fontSize="5.5" fontFamily="Outfit, sans-serif" fontWeight="600" fill="#3E3836">EV</text>
          <polygon points="42,552 385,552 385,748 42,748" fill="none" stroke="#3E3836" strokeWidth="2.6" strokeLinejoin="miter" />
        </svg>
      );
    case "5":
      return (
        <svg aria-hidden="true" width="394" height="250" viewBox="18 196 344 218" fontFamily="Zen Maru Gothic, sans-serif">
          <defs>
            <pattern id="floor-h5" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="4" stroke="#3E3836" strokeWidth="0.8" />
            </pattern>
            <pattern id="floor-sh5" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <line x1="0" y1="0" x2="0" y2="3" stroke="#B9A99C" strokeWidth="0.5" />
            </pattern>
          </defs>
          <rect x="70" y="214" width="287" height="6" fill="url(#floor-h5)" />
          <polygon points="70,220 357,220 357,410 70,410" fill="#EDE3D6" />
          <polygon points="26,202 48,202 48,300 26,300" fill="#EDE3D6" />
          <rect x="76" y="291" width="214" height="55" fill="#F8F3ED" stroke="#3E3836" strokeWidth="0.7" strokeDasharray="3 2" />
          <path d="M76 291 L290 346 M290 291 L76 346" stroke="#B9A99C" strokeWidth="0.6" />
          <rect x="172.0" y="313.5" width="22" height="10" fill="#F8F3ED" />
          <text x="183.0" y="321.5" textAnchor="middle" fontSize="7" fill="#8A7B75">吹抜</text>
          <rect x="336" y="254" width="18" height="33" fill="url(#floor-sh5)" stroke="#3E3836" strokeWidth="0.8" />
          <rect x="336" y="361" width="18" height="41" fill="url(#floor-sh5)" stroke="#3E3836" strokeWidth="0.8" />
          <rect x="73" y="253" width="42" height="34" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="115" y="253" width="42" height="34" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="157" y="253" width="41" height="34" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="198" y="253" width="42" height="34" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="240" y="253" width="58" height="34" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="72" y="360" width="28" height="42" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="100" y="360" width="28" height="42" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="128" y="360" width="29" height="42" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="157" y="360" width="28" height="42" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="185" y="360" width="28" height="42" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="213" y="360" width="28" height="42" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="241" y="360" width="28" height="42" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="269" y="360" width="29" height="42" fill="#FFFDF9" stroke="#3E3836" strokeWidth="1.4" />
          <rect x="312" y="254" width="21" height="33" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="312" y1="258.1" x2="333" y2="258.1" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="312" y1="262.2" x2="333" y2="262.2" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="312" y1="266.4" x2="333" y2="266.4" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="312" y1="270.5" x2="333" y2="270.5" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="312" y1="274.6" x2="333" y2="274.6" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="312" y1="278.8" x2="333" y2="278.8" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="312" y1="282.9" x2="333" y2="282.9" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M322.5 285.0 V257.0 M320.5 259.0 L322.5 256.5 L324.5 259.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="312" y="361" width="21" height="41" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="312" y1="365.1" x2="333" y2="365.1" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="312" y1="369.2" x2="333" y2="369.2" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="312" y1="373.3" x2="333" y2="373.3" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="312" y1="377.4" x2="333" y2="377.4" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="312" y1="381.5" x2="333" y2="381.5" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="312" y1="385.6" x2="333" y2="385.6" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="312" y1="389.7" x2="333" y2="389.7" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="312" y1="393.8" x2="333" y2="393.8" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="312" y1="397.9" x2="333" y2="397.9" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M322.5 400.0 V364.0 M320.5 366.0 L322.5 363.5 L324.5 366.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="292" y="300" width="28" height="45" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="292" y1="304.1" x2="320" y2="304.1" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="292" y1="308.2" x2="320" y2="308.2" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="292" y1="312.3" x2="320" y2="312.3" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="292" y1="316.4" x2="320" y2="316.4" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="292" y1="320.5" x2="320" y2="320.5" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="292" y1="324.5" x2="320" y2="324.5" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="292" y1="328.6" x2="320" y2="328.6" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="292" y1="332.7" x2="320" y2="332.7" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="292" y1="336.8" x2="320" y2="336.8" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="292" y1="340.9" x2="320" y2="340.9" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M306.0 343.0 V303.0 M304.0 305.0 L306.0 302.5 L308.0 305.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="29" y="208" width="16" height="50" fill="#F6EFE6" stroke="#3E3836" strokeWidth="1" />
          <line x1="33.0" y1="208" x2="33.0" y2="258" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="37.0" y1="208" x2="37.0" y2="258" stroke="#3E3836" strokeWidth="0.45" />
          <line x1="41.0" y1="208" x2="41.0" y2="258" stroke="#3E3836" strokeWidth="0.45" />
          <path d="M31.0 233.0 H42.0 M40.0 231.0 L42.5 233.0 L40.0 235.0" fill="none" stroke="#E8742A" strokeWidth="0.9" />
          <rect x="301" y="256" width="10" height="14" fill="#E2D7CA" stroke="#3E3836" strokeWidth="1" />
          <path d="M301 256 L311 270 M311 256 L301 270" stroke="#3E3836" strokeWidth="0.5" />
          <rect x="301.0" y="259.5" width="10" height="7" fill="#E2D7CA" />
          <text x="306.0" y="265.2" textAnchor="middle" fontSize="5.5" fontFamily="Outfit, sans-serif" fontWeight="600" fill="#3E3836">EV</text>
          <rect x="301" y="363" width="10" height="14" fill="#E2D7CA" stroke="#3E3836" strokeWidth="1" />
          <path d="M301 363 L311 377 M311 363 L301 377" stroke="#3E3836" strokeWidth="0.5" />
          <rect x="301.0" y="366.5" width="10" height="7" fill="#E2D7CA" />
          <text x="306.0" y="372.2" textAnchor="middle" fontSize="5.5" fontFamily="Outfit, sans-serif" fontWeight="600" fill="#3E3836">EV</text>
          <polygon points="70,220 357,220 357,410 70,410" fill="none" stroke="#3E3836" strokeWidth="2.6" strokeLinejoin="miter" />
          <polygon points="26,202 48,202 48,300 26,300" fill="none" stroke="#3E3836" strokeWidth="2.6" strokeLinejoin="miter" />
        </svg>
      );
  }
}
