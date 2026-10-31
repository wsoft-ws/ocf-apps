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

const NOTE_STROKES = [
  "M20 26 l8 -10 l8 10",
  "M44 16 v12 m-6 -6 h12",
  "M64 22 a6 6 0 1 0 0.1 0",
  "M86 16 l10 10 m0 -10 l-10 10",
  "M110 28 h14 m-7 -12 v12",
  "M20 56 a6 6 0 1 0 0.1 0",
  "M40 50 l8 -6 l8 6 l-8 6 z",
  "M66 44 v12 h10",
  "M92 44 l10 12 m-10 0 l10 -12",
  "M20 84 l8 -10 l8 10 m-8 -10 v10",
  "M46 76 h12 v10",
  "M70 80 a5 5 0 1 0 0.1 0 m12 0 a5 5 0 1 0 0.1 0",
  "M102 74 v12 m-6 -6 l12 0",
];

/** 検疫室の書き置き(旅人の字)。幅を指定しなければ親の幅いっぱい */
export function NoteDrawing({ width, height }: { width?: number; height?: number }) {
  return (
    <svg
      viewBox="0 0 140 96"
      width={width}
      height={height}
      className={width ? undefined : "fill-width"}
      role="img"
      aria-label="書き置き"
    >
      {NOTE_STROKES.map((d) => (
        <path key={d} d={d} stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      ))}
    </svg>
  );
}
