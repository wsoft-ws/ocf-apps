import type { HiveMember } from "../../data/inventory";

/** Hiveの同僚のアイコン。「あなた」は出さない */
export function HiveAvatar({ member, size = 36 }: { member: Exclude<HiveMember, "me">; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className="hive-avatar" aria-hidden="true">
      {member === "ogawa" && (
        <>
          <circle cx="20" cy="20" r="20" fill="#D2B6A8" />
          <rect x="8" y="26" width="24" height="16" rx="10" fill="#8A7B75" />
          <circle cx="20" cy="18" r="8" fill="#F4E6D8" />
          <path d="M11 15 a9 7 0 0 1 18 0 z" fill="#3E3836" />
          <rect x="28" y="13" width="6" height="2" fill="#3E3836" />
        </>
      )}
      {member === "tanaka" && (
        <>
          <circle cx="20" cy="20" r="20" fill="#C9B9AC" />
          <rect x="8" y="26" width="24" height="16" rx="10" fill="#6A6264" />
          <circle cx="20" cy="18" r="8" fill="#F4E6D8" />
          <path d="M12 15 a8 7 0 0 1 16 0 v-2 a8 6 0 0 0 -16 0 z" fill="#B5ABA6" />
          <rect x="13" y="17" width="6" height="3" rx="1.5" fill="#3E3836" />
          <rect x="21" y="17" width="6" height="3" rx="1.5" fill="#3E3836" />
        </>
      )}
      {member === "navis" && (
        <>
          <circle cx="20" cy="20" r="20" fill="#4A4547" />
          <rect x="10" y="12" width="20" height="16" rx="5" fill="#8A7B75" />
          <rect x="14" y="18" width="4" height="4" fill="#F2C89B" />
          <rect x="22" y="18" width="4" height="4" fill="#F2C89B" />
          <rect x="19" y="6" width="2" height="6" fill="#8A7B75" />
          <circle cx="20" cy="6" r="2" fill="#E8742A" />
        </>
      )}
      {member === "saeki" && (
        <>
          <circle cx="20" cy="20" r="20" fill="#E3D0C2" />
          <rect x="8" y="26" width="24" height="16" rx="10" fill="#9C8C85" />
          <circle cx="20" cy="18" r="8" fill="#F4E6D8" />
          <path d="M10 16 L20 7 L30 16 Z" fill="#E8742A" />
          <path d="M29 15 l5 3 l-1 -5 z" fill="#E8742A" />
        </>
      )}
    </svg>
  );
}
