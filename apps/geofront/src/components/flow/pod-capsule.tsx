export function PodCapsule() {
  return (
    <div className="pod-capsule" aria-hidden="true">
      <svg width="40" height="30" viewBox="-20 -15 40 30">
        <ellipse className="pod-heat" cx="0" cy="8" rx="9" ry="6" fill="#F2B79A" />
        <ellipse cx="0" cy="0" rx="11" ry="7" fill="#EEF0F5" />
        <ellipse cx="0" cy="0" rx="17" ry="2.5" fill="#8C9BC0" />
        <circle cx="0" cy="-10" r="2" fill="#F2B79A" />
        <rect x="-1" y="-9" width="2" height="4" fill="#EEF0F5" />
      </svg>
    </div>
  );
}
