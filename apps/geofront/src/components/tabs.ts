export type Tab = { label: string; to: string; exact?: boolean };

export const POD_TABS: Tab[] = [
  { label: "設定", to: "/blast", exact: true },
  { label: "ミッション", to: "/blast/mission" },
  { label: "コレクション", to: "/blast/collection" },
  { label: "ランキング", to: "/blast/ranking" },
];

export const INVENTORY_TABS: Tab[] = [
  { label: "ホーム", to: "/mistery", exact: true },
  { label: "Hive", to: "/mistery/hive" },
  // 台帳詳細(/mistery/ledger/$itemNo)を開いている間も台帳タブを選択中にする
  { label: "台帳", to: "/mistery/ledger" },
  { label: "地図", to: "/mistery/map" },
];
