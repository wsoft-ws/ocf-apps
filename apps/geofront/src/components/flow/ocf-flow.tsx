import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { InventoryHomeApp } from "../inventory/inventory-home-app";
import { OcfLogo } from "../ocf-logo";
import { PodSetupApp } from "../pod/pod-setup-app";
import { PodCapsule } from "./pod-capsule";
import { Scenery } from "./scenery";

/** orbit = シューティング(人事部・軌道上) / ground = 謎解き(在庫管理部・地上) */
type Side = "orbit" | "ground";
/** rest = アプリ操作中 / leave = 風景を全画面に広げる / move = 降下・上昇中 */
type Phase = "rest" | "leave" | "move";

const ORBIT_ALTITUDE_KM = 412;
const LEAVE_MS = 700;
const MOVE_MS = 3400;

function easeInOutQuad(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/**
 * Pod設定ホーム(軌道) ⇄ 降下演出 ⇄ 在庫管理端末ホーム(地上) の通し画面。
 * 見た目の切り替えはほぼstyles.cssが.stageのdata属性を見て行い、ここでは状態と高度の数字だけ持つ。
 * URL(/blast, /mistery)は移動が完了したタイミングでのみ同期する(演出中に差し替えるとルート遷移で演出が巻き戻るため)。
 */
export function OcfFlow({ initialSide }: { initialSide: Side }) {
  const navigate = useNavigate();
  const [side, setSide] = useState<Side>(initialSide);
  const [phase, setPhase] = useState<Phase>("rest");
  const [descending, setDescending] = useState(true);
  const [altitude, setAltitude] = useState(ORBIT_ALTITUDE_KM);
  const timers = useRef<number[]>([]);
  const frame = useRef<number | null>(null);
  // 移動ボタンは出発側のヘッダーごとinertになりフォーカスが消えるので、到着側のボタンへ移す
  const orbitTravelButton = useRef<HTMLButtonElement>(null);
  const groundTravelButton = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<Side | null>(null);

  useEffect(
    () => () => {
      timers.current.forEach((t) => clearTimeout(t));
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  useEffect(() => {
    if (phase === "rest" && pendingFocus.current === side) {
      pendingFocus.current = null;
      (side === "orbit" ? orbitTravelButton : groundTravelButton).current?.focus();
    }
  });

  useEffect(() => {
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", side === "orbit" ? "#161C31" : "#8A7B75");
  }, [side]);

  function travel() {
    if (phase !== "rest") return;
    const down = side === "orbit";
    const target: Side = down ? "ground" : "orbit";
    const targetPath = target === "ground" ? "/mistery" : "/blast";
    pendingFocus.current = target;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setSide(target);
      void navigate({ to: targetPath, replace: true });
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
        setSide(target);
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / MOVE_MS);
          setAltitude(Math.round(from + (to - from) * easeInOutQuad(t)));
          frame.current = t < 1 ? requestAnimationFrame(tick) : null;
        };
        frame.current = requestAnimationFrame(tick);
      }, LEAVE_MS),
      window.setTimeout(() => {
        setPhase("rest");
        void navigate({ to: targetPath, replace: true });
      }, LEAVE_MS + MOVE_MS + 100),
    ];
  }

  const resting = phase === "rest";
  const showOrbit = resting && side === "orbit";
  const showGround = resting && side === "ground";

  return (
    <div className="stage-wrap">
      <main className="stage" data-side={side} data-phase={phase} data-direction={descending ? "down" : "up"}>
        <Scenery />

        <header className="side-head side-head--orbit" data-visible={showOrbit} inert={!showOrbit}>
          <div className="side-head__bar">
            <span className="brand">
              <OcfLogo color="#EEF0F5" />
              OCF
            </span>
            <button ref={orbitTravelButton} type="button" className="travel-button" onClick={travel}>
              謎解きへ
              <ArrowIcon direction="down" />
            </button>
          </div>
          <h1 className="side-head__title">Pod No.16</h1>
          <span className="dept-chip">
            <TargetIcon />
            シューティング<span className="dept-chip__dept">· 人事部</span>
          </span>
        </header>

        <header className="side-head side-head--ground" data-visible={showGround} inert={!showGround}>
          <div className="side-head__bar">
            <span className="brand">
              <OcfLogo color="#3E3836" />
              OCF
            </span>
            <button ref={groundTravelButton} type="button" className="travel-button" onClick={travel}>
              シューティングへ
              <ArrowIcon direction="up" />
            </button>
          </div>
          <h1 className="side-head__title">11.01</h1>
          <span className="dept-chip">
            <SearchIcon />
            謎解き<span className="dept-chip__dept">· 在庫管理部</span>
          </span>
        </header>

        <div className="altimeter" data-low={altitude < 150}>
          <span className="altimeter__label" role="status">
            {resting ? "" : descending ? "謎解き（地上）へ移動中" : "シューティング（軌道）へ移動中"}
          </span>
          <span className="altimeter__value" aria-hidden="true">
            {altitude}
            <span className="altimeter__unit"> km</span>
          </span>
        </div>

        <PodCapsule />

        <div className="app-layer app-layer--orbit" data-visible={showOrbit} inert={!showOrbit}>
          <PodSetupApp />
        </div>
        <div className="app-layer app-layer--ground" data-visible={showGround} inert={!showGround}>
          <InventoryHomeApp />
        </div>
      </main>
    </div>
  );
}

function ArrowIcon({ direction }: { direction: "up" | "down" }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {direction === "down" ? (
        <>
          <path d="M12 4v16" />
          <path d="M5 13l7 7 7-7" />
        </>
      ) : (
        <>
          <path d="M12 20V4" />
          <path d="M5 11l7-7 7 7" />
        </>
      )}
    </svg>
  );
}

function TargetIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L21 21" />
    </svg>
  );
}
