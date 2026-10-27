import { useSyncExternalStore } from "react";

import type { PodIconId } from "./pod-icons";

/** 特殊弾頭。並び順がゲーム側の内部ID(mantleのwarhead、0〜3)になる */
const WARHEAD_IDS = ["heavy", "spread", "rapid", "homing"] as const;
export type WarheadId = (typeof WARHEAD_IDS)[number];

// 弾頭の入れ替え前にこの端末へ保存された値。番号は同じなので、同じ番号の新しい弾頭に読み替える
const LEGACY_WARHEADS: Record<string, WarheadId> = { linear: "rapid", magnetic: "homing" };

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
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<Record<keyof PodSettings, string>>;
      current = { ...DEFAULTS, ...(parsed as Partial<PodSettings>) };
      const warhead = parsed.warhead ?? "";
      if (!(WARHEAD_IDS as readonly string[]).includes(warhead)) {
        current = { ...current, warhead: LEGACY_WARHEADS[warhead] ?? DEFAULTS.warhead };
      }
    }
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
