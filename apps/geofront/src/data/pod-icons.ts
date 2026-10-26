import { COLLECTION } from "./pod";

/** ランキングに表示するPodアイコン。並び順がmantleに保存する番号(0〜9)になる */
export const POD_ICONS = [
  { id: "std", name: "ふつう" },
  { id: "blue", name: "ブルー" },
  { id: "peach", name: "ピーチ" },
  { id: "night", name: "ナイト" },
  { id: "ring", name: "リング" },
  { id: "ears", name: "ネコ" },
  { id: "antenna", name: "アンテナ" },
  { id: "star", name: "スター" },
  { id: "helm", name: "ヘルメット", unlock: "コレクションで「宇宙ヘルメット」を回収" },
  { id: "crown", name: "クラウン", unlock: "デイリーランキングで1位" },
] as const;

export type PodIconId = (typeof POD_ICONS)[number]["id"];

export function podIconAt(index: number | undefined): PodIconId {
  return POD_ICONS[index ?? 0]?.id ?? "std";
}

export function podIconIndex(id: PodIconId): number {
  return POD_ICONS.findIndex((icon) => icon.id === id);
}

/**
 * 解放条件つきのアイコンを使えるか。
 * TODO: コレクションはまだデザインの仮データ、デイリーランキングは未実装なので、
 * それぞれ実データにつないだらここを差し替える。
 */
export function isPodIconUnlocked(id: PodIconId): boolean {
  switch (id) {
    case "helm":
      return COLLECTION.some((debris) => debris.found?.icon === "helmet");
    case "crown":
      return false;
    default:
      return true;
  }
}
