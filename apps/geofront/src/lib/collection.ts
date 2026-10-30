import { useMemo, useSyncExternalStore } from "react";

import { COLLECTION, DEMO_FULL_FOUND_AT, type Debris } from "../data/pod";
import { ensureUser, fetchCollection } from "./current-user";

/** 回収状況の見た目を確かめるための切り替え(開発中だけ、コレクションの ?demo=)。off で元に戻す */
export type CollectionDemo = "empty" | "full";

export type CollectionState = {
  status: "loading" | "ready" | "failed";
  /** 全種類のデブリと、その回収状況 */
  collection: Debris[];
};

type Loaded = { status: "loading" } | { status: "failed" } | { status: "ready"; foundAt: Record<string, string> };

const DEMO_KEY = "ocf.collection-demo";
const CELEBRATED_KEY = "ocf.collection-celebrated";
const listeners = new Set<() => void>();
const LOADING: Loaded = { status: "loading" };
let loaded: Loaded = LOADING;
let inflight: Promise<void> | null = null;

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const clockFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** 回収日時を「11.01 13:20」の形にする(日本時間) */
function formatFoundAt(iso: string): string {
  const parts = Object.fromEntries(clockFormat.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${parts.month}.${parts.day} ${parts.hour}:${parts.minute}`;
}

/**
 * mantleから回収状況を読み直す。プレイのたびに増えるので、コレクションやアイコン選択を開くたびに呼ぶ。
 * 読み直しに失敗しても、前に読めた内容があればそれを出し続ける。
 */
export function reloadCollection() {
  inflight ??= ensureUser()
    .then((user) => fetchCollection(user.id))
    .then(
      (record) => {
        loaded = {
          status: "ready",
          foundAt: Object.fromEntries(record.found.map((f) => [f.debris, formatFoundAt(f.found_at)])),
        };
      },
      () => {
        if (loaded.status !== "ready") loaded = { status: "failed" };
      },
    )
    .finally(() => {
      inflight = null;
      emit();
    });
}

// ?demo= で選んだ状態は、開発中に画面をまたいで確かめられるようタブを閉じるまで覚えておく
// (コンプリート後にPod設定へ移っても「コレクター」が解放されたままになる)。本番では使わない
function readDemo(): CollectionDemo | undefined {
  if (!import.meta.env.DEV) return undefined;
  try {
    const saved = sessionStorage.getItem(DEMO_KEY);
    return saved === "empty" || saved === "full" ? saved : undefined;
  } catch {
    return undefined;
  }
}

export function setCollectionDemo(demo: CollectionDemo | undefined) {
  if (!import.meta.env.DEV) return;
  try {
    if (demo) sessionStorage.setItem(DEMO_KEY, demo);
    else sessionStorage.removeItem(DEMO_KEY);
  } catch {
    // 保存できなくても、この画面の表示には影響しない
  }
  emit();
}

function stateFor(source: Loaded, demo: CollectionDemo | undefined): CollectionState {
  switch (demo) {
    case "empty":
      return { status: "ready", collection: COLLECTION.map((d) => ({ ...d, foundAt: undefined })) };
    case "full":
      return { status: "ready", collection: COLLECTION.map((d) => ({ ...d, foundAt: DEMO_FULL_FOUND_AT[d.no] })) };
  }
  if (source.status !== "ready") return { status: source.status, collection: COLLECTION };
  return {
    status: "ready",
    collection: COLLECTION.map((d) => ({ ...d, foundAt: source.foundAt[d.icon] })),
  };
}

/** 全種類のデブリと、その回収状況。読み込みは reloadCollection() で始める */
export function useCollection(): CollectionState {
  const source = useSyncExternalStore(
    subscribe,
    () => loaded,
    () => LOADING,
  );
  const demo = useSyncExternalStore(subscribe, readDemo, () => undefined);
  return useMemo(() => stateFor(source, demo), [source, demo]);
}

export function isCollectionComplete({ status, collection }: CollectionState): boolean {
  return status === "ready" && collection.every((d) => d.foundAt !== undefined);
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
