import { createContext, useContext, type RefObject } from "react";

/** orbit = シューティング(人事部・軌道上) / ground = 謎解き(在庫管理部・地上) */
export type Side = "orbit" | "ground";
/** rest = アプリ操作中 / leave = 風景を全画面に広げる / move = 降下・上昇中 */
export type Phase = "rest" | "leave" | "move";

type StageContextValue = {
  side: Side;
  phase: Phase;
  /** 反対側(軌道 ⇄ 地上)へ降下・上昇演出つきで移動する。行き先を省くと反対側のホーム */
  travel: (path?: string) => void;
  /** 移動後にフォーカスを戻す先。表示中の画面の移動ボタンが持つ */
  travelButtonRef: RefObject<HTMLButtonElement | null>;
};

export const StageContext = createContext<StageContextValue | null>(null);

export function useStage() {
  const stage = useContext(StageContext);
  if (!stage) throw new Error("useStageは<Stage>の中で使う");
  return stage;
}
