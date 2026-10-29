import { useMemo, useSyncExternalStore } from "react";

import { COLLECTION, DEMO_FULL_FOUND_AT, type Debris } from "../data/pod";

/** 回収状況の見た目を確かめるための切り替え(コレクションの ?demo=)。off で元に戻す */
export type CollectionDemo = "empty" | "full";

// 回収状況はまだ仮データなので、?demo= で選んだ状態をタブを閉じるまで覚えておく。
// コンプリート後にPod設定へ移っても「コレクター」が解放されたままになるように、画面をまたいで共有する
const DEMO_KEY = "ocf.collection-demo";
const CELEBRATED_KEY = "ocf.collection-celebrated";
const listeners = new Set<() => void>();

function readDemo(): CollectionDemo | undefined {
  try {
    const saved = sessionStorage.getItem(DEMO_KEY);
    return saved === "empty" || saved === "full" ? saved : undefined;
  } catch {
    return undefined;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setCollectionDemo(demo: CollectionDemo | undefined) {
  try {
    if (demo) sessionStorage.setItem(DEMO_KEY, demo);
    else sessionStorage.removeItem(DEMO_KEY);
  } catch {
    // 保存できなくても、この画面の表示には影響しない
  }
  for (const listener of listeners) listener();
}

function collectionFor(demo: CollectionDemo | undefined): Debris[] {
  switch (demo) {
    case "empty":
      return COLLECTION.map((d) => ({ ...d, foundAt: undefined }));
    case "full":
      return COLLECTION.map((d) => ({ ...d, foundAt: d.foundAt ?? DEMO_FULL_FOUND_AT[d.no] }));
    default:
      return COLLECTION;
  }
}

/** 全種類のデブリと、その回収状況 */
export function useCollection(): Debris[] {
  const demo = useSyncExternalStore(subscribe, readDemo, () => undefined);
  return useMemo(() => collectionFor(demo), [demo]);
}

export function isCollectionComplete(collection: Debris[]): boolean {
  return collection.every((d) => d.foundAt !== undefined);
}

/** コンプリートのお祝いをもう見たか。初めてそろったときだけ自動で開く */
export function hasCelebrated(): boolean {
  try {
    return localStorage.getItem(CELEBRATED_KEY) === "1";
  } catch {
    return false;
  }
}

export function rememberCelebrated() {
  try {
    localStorage.setItem(CELEBRATED_KEY, "1");
  } catch {
    // 保存できなければ、次に開いたときもう一度お祝いが出るだけ
  }
}
