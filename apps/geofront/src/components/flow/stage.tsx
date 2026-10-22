import { Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { PodCapsule } from "./pod-capsule";
import { Scenery } from "./scenery";
import { StageContext, type Phase, type Side } from "./stage-context";

const ORBIT_ALTITUDE_KM = 412;
const LEAVE_MS = 700;
const MOVE_MS = 3400;

const HOME_PATH = { orbit: "/blast", ground: "/mistery" } as const;

function easeInOutQuad(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/**
 * 全画面共通の舞台。軌道〜地上の風景・Pod・降下演出を持ち、各画面は<Outlet>に入る。
 * 軌道側(/blast配下)か地上側(/mistery配下)かはURLから決まる。
 * 見た目の切り替えはほぼstyles.cssが.stageのdata属性を見て行い、ここでは状態と高度の数字だけ持つ。
 */
export function Stage() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const side: Side = pathname.startsWith("/mistery") ? "ground" : "orbit";
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>("rest");
  const [descending, setDescending] = useState(true);
  const [altitude, setAltitude] = useState(ORBIT_ALTITUDE_KM);
  const timers = useRef<number[]>([]);
  const frame = useRef<number | null>(null);
  // 移動ボタンは出発側の画面ごと消えてフォーカスが失われるので、到着側の画面の移動ボタンへ移す
  const travelButtonRef = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef(false);

  useEffect(
    () => () => {
      timers.current.forEach((t) => clearTimeout(t));
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  useEffect(() => {
    if (phase === "rest" && pendingFocus.current) {
      pendingFocus.current = false;
      travelButtonRef.current?.focus();
    }
  }, [phase, pathname]);

  function travel(path?: string) {
    if (phase !== "rest") return;
    const down = side === "orbit";
    const target: Side = down ? "ground" : "orbit";
    const destination = path ?? HOME_PATH[target];
    pendingFocus.current = true;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      void navigate({ to: destination, replace: true });
      return;
    }

    const from = down ? ORBIT_ALTITUDE_KM : 0;
    const to = down ? 0 : ORBIT_ALTITUDE_KM;
    setDescending(down);
    setAltitude(from);
    setPhase("leave");
    timers.current = [
      window.setTimeout(() => {
        setPhase("move");
        void navigate({ to: destination, replace: true });
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / MOVE_MS);
          setAltitude(Math.round(from + (to - from) * easeInOutQuad(t)));
          frame.current = t < 1 ? requestAnimationFrame(tick) : null;
        };
        frame.current = requestAnimationFrame(tick);
      }, LEAVE_MS),
      window.setTimeout(() => setPhase("rest"), LEAVE_MS + MOVE_MS + 100),
    ];
  }

  const resting = phase === "rest";

  return (
    <StageContext value={{ side, phase, travel, travelButtonRef }}>
      <div className="stage-wrap">
        <main className="stage" data-side={side} data-phase={phase} data-direction={descending ? "down" : "up"}>
          <Scenery />
          <PodCapsule />

          <div className="altimeter" data-low={altitude < 150}>
            <span className="altimeter__label" role="status">
              {resting ? "" : descending ? "謎解き（地上）へ移動中" : "シューティング（軌道）へ移動中"}
            </span>
            <span className="altimeter__value" aria-hidden="true">
              {altitude}
              <span className="altimeter__unit"> km</span>
            </span>
          </div>

          <Outlet />
        </main>
      </div>
    </StageContext>
  );
}
