const INK = "#3E3836";
const FILM = "#E9F0F2";
const FILM_EDGE = "#8A9CA6";

/** 遺留品 No.1〜5 の絵(64×64) */
export function ItemIcon({ no, size }: { no: 1 | 2 | 3 | 4 | 5; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      {no === 1 && (
        <>
          <rect x="8" y="10" width="48" height="44" rx="2" fill="#FBF8F4" stroke={INK} strokeWidth="2.5" />
          <path d="M14 18h36M14 26h24M14 34h30M14 42h18" stroke="#C9B9AC" strokeWidth="3" />
          <circle cx="44" cy="42" r="4" fill="#F2C89B" stroke={INK} strokeWidth="1.5" />
          <path d="M18 10 l3 5 3-5 M34 10 l3 5 3-5" fill="none" stroke={INK} strokeWidth="1.5" />
        </>
      )}
      {no === 2 && (
        <>
          <path d="M10 46 C22 10, 34 52, 54 16" fill="none" stroke="#E8742A" strokeWidth="3" strokeLinecap="round" />
          <path d="M10 54 C26 24, 38 58, 54 28" fill="none" stroke="#7FA39A" strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {no === 3 && (
        <>
          <rect x="12" y="6" width="40" height="52" rx="2" fill="#FBF8F4" stroke={INK} strokeWidth="2.5" />
          <circle cx="32" cy="30" r="12" fill="none" stroke="#C9B9AC" strokeWidth="2" />
          <path d="M32 30 l10 -6 M32 30 l-8 -9 M32 30 l2 12" stroke={INK} strokeWidth="1.8" />
          <rect x="36" y="44" width="14" height="10" fill="#F2E3B3" stroke={INK} strokeWidth="1.5" />
        </>
      )}
      {no === 4 && (
        <>
          <rect x="10" y="12" width="44" height="40" rx="3" fill={FILM} stroke={FILM_EDGE} strokeWidth="2" opacity="0.9" />
          <path d="M32 32 L18 20 M32 32 L48 22 M32 32 L40 46" stroke={INK} strokeWidth="1.5" />
          <ellipse cx="32" cy="32" rx="5" ry="4" fill="#8A7B75" />
        </>
      )}
      {no === 5 && (
        <>
          <rect x="6" y="18" width="32" height="32" rx="3" fill={FILM} stroke={FILM_EDGE} strokeWidth="2" />
          <rect x="16" y="12" width="32" height="32" rx="3" fill={FILM} stroke={FILM_EDGE} strokeWidth="2" />
          <rect x="26" y="6" width="32" height="32" rx="3" fill={FILM} stroke={FILM_EDGE} strokeWidth="2" />
          <circle cx="42" cy="22" r="10" fill="none" stroke={INK} strokeWidth="1.5" />
          <circle cx="42" cy="22" r="2" fill={INK} />
        </>
      )}
    </svg>
  );
}

/** 書き置きの下の長短の傷(長＝1・短＝0)。1000・1001 → 8・9 → H・I */
const POST_MARKS = [70, 84, 98, 112, 148, 162, 176, 190].map((x, i) => ({ x, long: [0, 4, 7].includes(i) }));

/** 星図の線の角度(隕石の模様と同じ) */
const POST_STAR_LINES = ["M0 0 L22.0 0.0", "M0 0 L11.0 -19.1", "M0 0 L-11.0 -19.1", "M0 0 L-22.0 2.2", "M0 0 L-6.6 20.9", "M0 0 L15.4 15.4"];

/**
 * 宇宙人の書き置き(絵手紙)。字はなく、人間の棒人間(グループの人数)とひざくらいの丸い子、
 * 下に長短の傷8本(HI)、隅に隕石と同じ星図。幅を指定しなければ親の幅いっぱい。
 */
export function PostDrawing({ people = 4, width, height }: { people?: number; width?: number; height?: number }) {
  const count = Math.min(5, Math.max(1, Math.round(people)));
  const xs = Array.from({ length: count }, (_, i) => 46 + i * 38);
  const kid = xs[xs.length - 1] + 56;
  return (
    <svg
      viewBox="0 0 340 220"
      width={width}
      height={height}
      className={width ? undefined : "fill-width"}
      role="img"
      aria-label={`書き置きの絵。人が${count}人並んでいて、ひざくらいの丸い子が手を振っている。下に長短の傷8本、隅に星図`}
    >
      <rect x="4" y="4" width="332" height="212" rx="6" fill="#FBF3E4" stroke={INK} strokeWidth="2" />
      <rect x="12" y="12" width="316" height="196" rx="3" fill="none" stroke="#D9C7B0" strokeWidth="1.5" strokeDasharray="4 4" />
      {xs.map((x) => (
        <g key={x} stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none">
          <circle cx={x} cy="62" r="9" />
          <path d={`M${x} 71 v30 M${x} 80 l-12 10 M${x} 80 l12 10 M${x} 101 l-9 18 M${x} 101 l9 18`} />
        </g>
      ))}
      <g stroke={INK} strokeWidth="3" strokeLinecap="round">
        <circle cx={kid} cy="104" r="15" fill="#F2C2A0" />
        <circle cx={kid - 5} cy="101" r="2" fill={INK} stroke="none" />
        <circle cx={kid + 5} cy="101" r="2" fill={INK} stroke="none" />
        <path d={`M${kid + 13} 96 l9 -14 M${kid + 22} 82 l-3 -3 M${kid + 22} 82 l4 -1`} fill="none" />
        <path d={`M${kid - 6} 119 v6 M${kid + 6} 119 v6`} />
      </g>
      {POST_MARKS.map(({ x, long }) => (
        <path key={x} d={long ? `M${x} 150 v40` : `M${x} 161 v18`} stroke={INK} strokeWidth="4" strokeLinecap="round" />
      ))}
      <g transform="translate(286 52)" stroke="#8A7B75" strokeWidth="1.4" fill="none">
        <circle r="26" strokeDasharray="2 3" />
        {POST_STAR_LINES.map((d) => (
          <path key={d} d={d} />
        ))}
        <circle r="3" fill="#8A7B75" />
      </g>
    </svg>
  );
}
