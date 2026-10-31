export type Tab = { label: string; to: string; exact?: boolean };

export const POD_TABS: Tab[] = [
  { label: "設定", to: "/blast", exact: true },
  { label: "ミッション", to: "/blast/mission" },
  { label: "コレクション", to: "/blast/collection" },
  { label: "ランキング", to: "/blast/ranking" },
];
