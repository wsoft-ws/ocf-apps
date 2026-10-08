export function OcfLogo({ color }: { color: string }) {
  return (
    <svg width="28" height="28" viewBox="0 0 100 100" fill="none" aria-hidden="true">
      <circle
        cx="50"
        cy="50"
        r="36"
        stroke={color}
        strokeWidth="13"
        strokeDasharray="204 22.2"
        transform="rotate(167 50 50)"
      />
      <line x1="50" y1="50" x2="91" y2="26" stroke={color} strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="50" cy="50" r="7.5" fill={color} />
      <circle cx="35.3" cy="58.5" r="4.2" fill={color} />
      <circle cx="26.6" cy="63.5" r="2.8" fill={color} />
      <circle cx="19.7" cy="67.5" r="1.8" fill={color} />
      <circle cx="14.5" cy="70.5" r="1.2" fill={color} />
    </svg>
  );
}
