import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";

import {
  canGoShooting,
  finishShooting,
  unlockedRecords,
  useMisteryProgress,
  useMisterySync,
} from "../../lib/mistery-progress";
import { useShootingDone, useShootingPolling } from "../../lib/shooting-booking";
import { AppWindow } from "../app-window";
import { useStage } from "../flow/stage-context";
import { LockIcon } from "../pod/pod-icon";
import { OcfLogo } from "../ocf-logo";
import { ArrowIcon, DeptChip, Screen } from "../screen";
import { StaffSheet } from "./staff-sheet";

export type MisteryTab = "chat" | "records" | "items" | "map";

const TABS: { tab: MisteryTab; label: string; to: string }[] = [
  { tab: "chat", label: "チャット", to: "/mistery" },
  { tab: "records", label: "記録", to: "/mistery/records" },
  { tab: "items", label: "遺留品", to: "/mistery/items" },
  { tab: "map", label: "地図", to: "/mistery/map" },
];

const LONG_PRESS_MS = 700;

/**
 * 謎解き側の1画面。夕方の倉庫のヘッダー、ウィンドウ、下のタブからなる(勤務予定はタブなし)。
 * ロゴを長押しするとスタッフモード(PIN入力)が開く。
 */
export function MisteryScreen({
  heading,
  title,
  tab,
  flush,
  footer,
  overlay,
  children,
}: {
  heading: string;
  /** ウィンドウのタイトルバー */
  title: string;
  /** 選択中のタブ。勤務予定ではタブを出さない */
  tab?: MisteryTab;
  flush?: boolean;
  footer?: ReactNode;
  /** 画面全体に重ねる表示(ヒント・写真の拡大など) */
  overlay?: ReactNode;
  children: ReactNode;
}) {
  const [staffOpen, setStaffOpen] = useState(false);
  useMisterySync();
  useShootingReturn();

  return (
    <Screen
      headHeight={190}
      overlap={34}
      art={<GroundArt />}
      head={
        <>
          <div className="screen-bar">
            <StaffLogo onLongPress={() => setStaffOpen(true)} />
            <ShootingChip />
          </div>
          <h1 className="screen-title mistery-title">{heading}</h1>
          <DeptChip />
        </>
      }
      overlay={
        <>
          {overlay}
          {staffOpen && <StaffSheet onClose={() => setStaffOpen(false)} />}
        </>
      }
    >
      <AppWindow title={title} flush={flush} footer={footer}>
        {children}
      </AppWindow>
      {tab && <MisteryTabs current={tab} />}
    </Screen>
  );
}

function MisteryTabs({ current }: { current: MisteryTab }) {
  const progress = useMisteryProgress();
  const anyNew = unlockedRecords(progress).some((r) => !progress.opened.includes(r));

  return (
    <nav className="app-tabs" aria-label="在庫管理部">
      {TABS.map(({ tab, label, to }) => (
        <Link
          key={tab}
          to={to}
          className="app-tabs__tab"
          // /mistery は他のタブの親パスなので、完全一致のときだけLinkに選択中と判定させる
          activeOptions={{ exact: tab === "chat" }}
          // 貸出申請(/mistery/loan)はチャットタブの中なので、選択中は画面側から指定する
          aria-current={tab === current ? "page" : undefined}
        >
          {label}
          {tab === "records" && anyNew && tab !== current && (
            <span className="app-tabs__dot">
              <span className="visually-hidden">新しい記録あり</span>
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}

/** OCFロゴ。長押しでスタッフモード */
function StaffLogo({ onLongPress }: { onLongPress: () => void }) {
  const timer = useRef<number | undefined>(undefined);
  const cancel = () => window.clearTimeout(timer.current);

  return (
    <span
      className="brand brand--staff"
      title="スタッフ：長押し"
      onPointerDown={() => {
        cancel();
        timer.current = window.setTimeout(onLongPress, LONG_PRESS_MS);
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
    >
      <OcfLogo color="#3E3836" />
      OCF
    </span>
  );
}

/**
 * 発進許可証を出したあと(段階6)、予約したシューティングを遊び終えたら翌朝の書き置きへ進める。
 * シューティングの結果はshuttleが予約をdoneにすることで届くので、段階6の間だけ予約を見に行く。
 */
function useShootingReturn() {
  const progress = useMisteryProgress();
  const waiting = progress.stage === 6;
  const done = useShootingDone();
  useShootingPolling(waiting);
  useEffect(() => {
    if (waiting && done) finishShooting();
  }, [waiting, done]);
}

/** シューティングへの入口。予約があるチームが貸出申請を通したあとに開く */
function ShootingChip() {
  const { travel, travelButtonRef } = useStage();
  const progress = useMisteryProgress();

  if (!canGoShooting(progress)) {
    return (
      <span className="shooting-chip shooting-chip--locked" title="貸出申請が承認されると開きます">
        <LockIcon size={12} color="currentColor" />
        シューティング
      </span>
    );
  }
  return (
    <button ref={travelButtonRef} type="button" className="shooting-chip" onClick={() => travel()}>
      シューティングへ
      <ArrowIcon direction="up" />
    </button>
  );
}

/** 夕方の空と倉庫(390×190) */
function GroundArt() {
  const lit = "#F2C89B";
  const dark = "#6A6264";
  return (
    <svg viewBox="0 0 390 190">
      <rect width="390" height="70" fill="#E9DCCF" />
      <rect y="70" width="390" height="50" fill="#E3D0C2" />
      <rect y="120" width="390" height="70" fill="#DCC3B4" />
      <circle cx="318" cy="70" r="11" fill="#F4E6D8" />
      <g transform="translate(290 100)">
        <path d="M0 12 L44 0 L88 12 Z" fill="#3E3A3C" />
        <rect y="12" width="88" height="42" fill="#4A4547" />
        <rect x="8" y="20" width="10" height="8" fill={lit} />
        <rect x="22" y="20" width="10" height="8" fill={dark} />
        <rect x="56" y="20" width="10" height="8" fill={dark} />
        <rect x="70" y="20" width="10" height="8" fill={lit} />
        <rect x="8" y="34" width="10" height="8" fill={dark} />
        <rect x="70" y="34" width="10" height="8" fill={lit} />
        <rect x="38" y="30" width="12" height="24" fill="#433E40" />
      </g>
      <rect y="154" width="390" height="36" fill="#9C8C85" />
      <rect y="154" width="390" height="3" fill="#5E5456" />
    </svg>
  );
}
