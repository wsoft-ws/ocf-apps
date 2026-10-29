/** ランキングに表示するPodアイコン。並び順がmantleに保存する番号(0〜10)になる */
export const POD_ICONS = [
  { id: "std", name: "ふつう" },
  { id: "blue", name: "ブルー" },
  { id: "peach", name: "ピーチ" },
  { id: "night", name: "ナイト" },
  { id: "ring", name: "リング" },
  { id: "ears", name: "ネコ" },
  { id: "antenna", name: "アンテナ" },
  { id: "star", name: "スター" },
  { id: "helm", name: "ヘルメット" },
  { id: "crown", name: "クラウン", unlock: "デイリーランキングで1位" },
  { id: "collector", name: "コレクター", unlock: "コレクションを全14種そろえる" },
] as const;

export type PodIconId = (typeof POD_ICONS)[number]["id"];

export function podIconAt(index: number | undefined): PodIconId {
  return POD_ICONS[index ?? 0]?.id ?? "std";
}

export function podIconIndex(id: PodIconId): number {
  return POD_ICONS.findIndex((icon) => icon.id === id);
}

/** 解放条件つきのアイコンを使えるか。mantleも同じ条件で確かめていて、満たさないと保存できない */
export function isPodIconUnlocked(
  id: PodIconId,
  { crownUnlocked, collectionComplete }: { crownUnlocked: boolean; collectionComplete: boolean },
): boolean {
  switch (id) {
    case "crown":
      return crownUnlocked;
    case "collector":
      return collectionComplete;
    default:
      return true;
  }
}
