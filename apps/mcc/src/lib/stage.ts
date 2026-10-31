import { useEffect, useState } from "react";

/** 会場モニターのデザインの原寸。画面サイズに合わせてこの比率のまま拡縮する。 */
export const STAGE_WIDTH = 1920;
export const STAGE_HEIGHT = 1080;

/** 1920×1080の画面を、表示先の画面に収まる倍率で拡縮する。 */
export function useStageScale() {
  const compute = () => Math.min(window.innerWidth / STAGE_WIDTH, window.innerHeight / STAGE_HEIGHT);
  const [scale, setScale] = useState(compute);
  useEffect(() => {
    const onResize = () => setScale(compute());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return scale;
}
