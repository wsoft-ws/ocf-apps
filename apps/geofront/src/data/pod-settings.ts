import { useSyncExternalStore } from "react";

import type { PodIconId } from "./pod-icons";

export type WarheadId = "heavy" | "spread" | "linear" | "magnetic";

type PodSettings = { name: string; ranked: boolean; warhead: WarheadId; icon: PodIconId };

// ranked/warhead/iconはmantleのユーザーレコードにも保存される(pod-setup-screen.tsx)。
// ここのlocalStorageは端末上の表示状態の保持用。
const STORAGE_KEY = "ocf.pod-settings";
const DEFAULTS: PodSettings = { name: "", ranked: true, warhead: "heavy", icon: "std" };

let current = DEFAULTS;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded) return;
  loaded = true;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) current = { ...DEFAULTS, ...(JSON.parse(saved) as Partial<PodSettings>) };
  } catch {
    // プライベートブラウズなどで読めないときは既定値のまま
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  load();
  return current;
}

/** Pod設定(なまえ・ランキング掲載・特殊弾頭)。タブを移動しても消えないよう画面の外に持つ */
// 画面の外の状態だけを触るので、コンポーネントの外に置いて毎回同じ関数を返す(useEffectの依存に入れても再実行されない)
function update(patch: Partial<PodSettings>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // 保存できなくても画面上の値は変わる
  }
  listeners.forEach((l) => l());
}

export function usePodSettings() {
  const settings = useSyncExternalStore(subscribe, getSnapshot, () => DEFAULTS);
  return [settings, update] as const;
}
