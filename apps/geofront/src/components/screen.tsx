import type { CSSProperties, ReactNode } from "react";

import { useStage } from "./flow/stage-context";
import { OcfLogo } from "./ocf-logo";

/**
 * 1画面ぶんの枠。上部のヘッダー(高さheadHeight、390px幅基準)と、それにoverlap px重なる本文からなる。
 * artがない画面(ホームや予約確認)は、後ろの風景(Scenery)がそのままヘッダーの絵になる。
 * cropを渡すと、その風景を上からcrop px切り詰めて見せる(ヘッダーを低くした画面用)。
 * sceneは画面ごとに風景の小物を動かすときの目印(Pod設定では母船の位置が違う)。
 */
export function Screen({
  headHeight,
  overlap,
  art,
  head,
  overlay,
  crop,
  scene,
  children,
}: {
  headHeight: 210 | 220 | 230 | 250 | 256 | 270 | 290;
  overlap: number;
  crop?: 34 | 40;
  scene?: "setup";
  art?: ReactNode;
  head: ReactNode;
  /** ヘッダーも含めて画面全体を覆う表示(見取り図の移動演出など) */
  overlay?: ReactNode;
  children: ReactNode;
}) {
  const { phase } = useStage();
  const style = { "--head-h": headHeight, "--overlap": overlap } as CSSProperties;

  return (
    <div
      className="screen"
      data-head={headHeight}
      data-crop={crop}
      data-scene={scene}
      style={style}
      inert={phase !== "rest"}
    >
      {art && (
        <div className="screen-art" aria-hidden="true">
          {art}
        </div>
      )}
      <div className="screen-head">{head}</div>
      <div className="screen-body">{children}</div>
      {overlay}
    </div>
  );
}

/** ヘッダー最上段のOCFロゴと、反対側へ移動するボタン。solidはヘッダーの絵とボタンが重なる画面用 */
export function ScreenBar({ solid = false }: { solid?: boolean }) {
  const { side, travel, travelButtonRef } = useStage();
  const toGround = side === "orbit";

  return (
    <div className="screen-bar">
      <span className="brand">
        <OcfLogo color={toGround ? "#EEF0F5" : "#3E3836"} />
        OCF
      </span>
      <button
        ref={travelButtonRef}
        type="button"
        className={solid ? "travel-button travel-button--solid" : "travel-button"}
        onClick={() => travel()}
      >
        {toGround ? "謎解きへ" : "シューティングへ"}
        <ArrowIcon direction={toGround ? "down" : "up"} />
      </button>
    </div>
  );
}

/** 「シューティング · 人事部」「謎解き · 在庫管理部」のチップ */
export function DeptChip({ small = false, showDept = true }: { small?: boolean; showDept?: boolean }) {
  const { side } = useStage();
  const orbit = side === "orbit";

  return (
    <span className={small ? "dept-chip dept-chip--small" : "dept-chip"}>
      {orbit ? <TargetIcon size={small ? 14 : 16} /> : <SearchIcon />}
      {orbit ? "シューティング" : "謎解き"}
      {showDept && <span className="dept-chip__dept">· {orbit ? "人事部" : "在庫管理部"}</span>}
    </span>
  );
}

export function ArrowIcon({ direction }: { direction: "up" | "down" | "left" }) {
  const paths = {
    down: ["M12 4v16", "M5 13l7 7 7-7"],
    up: ["M12 20V4", "M5 11l7-7 7 7"],
    left: ["M15 5l-7 7 7 7"],
  }[direction];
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
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

function TargetIcon({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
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
