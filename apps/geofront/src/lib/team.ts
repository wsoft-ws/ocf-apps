import { useEffect, useState } from "react";

import { ensureUser, fetchMyReservation } from "./current-user";
import { attachReservation } from "./mistery-progress";

/** 集合時間の何分前から受付(謎解き側は端末の利用)を始めるか */
const OPEN_BEFORE_MS = 10 * 60 * 1000;

export type Team = {
  /** 画面に出すグループ名(チームIDから作る) */
  label: string;
  people: number;
  meetAt: Date;
  issuedAt: Date;
  /** 受付が始まる時刻 */
  opensAt: Date;
};

export type TeamState = { status: "loading" } | { status: "none" } | { status: "failed" } | { status: "ready"; team: Team };

/**
 * 自分のチーム(予約)。採用通知・勤務予定・Pod設定の受付前表示で使う。
 * refreshKeyを変えると取り直す(勤務予定で予約IDを入力して紐付けた直後など)。
 */
export function useMyTeam(type: "mistery" | "shooting", refreshKey = 0): TeamState {
  const [state, setState] = useState<TeamState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    // refreshKeyでの取り直し(予約番号を入力して紐付けた直後など)でも、取り直し中は
    // 読み込み中の表示に戻す(紐付け前の「見つかりません」のまま固まって見えるのを防ぐ)。
    setState({ status: "loading" });
    void ensureUser()
      .then((user) => fetchMyReservation(user.id, type))
      .then(
        (reservation) => {
          if (cancelled) return;
          if (!reservation) {
            setState({ status: "none" });
            return;
          }
          // 謎解き側は、自分のチームの予約がわかった時点で進捗の報告先を覚える
          if (type === "mistery") attachReservation(reservation.id, reservation.table_id);
          const meetAt = new Date(reservation.visit_at);
          setState({
            status: "ready",
            team: {
              label: `G-${String(reservation.id).padStart(3, "0")}`,
              people: reservation.members?.length ?? 0,
              meetAt,
              issuedAt: new Date(reservation.created_at),
              opensAt: new Date(meetAt.getTime() - OPEN_BEFORE_MS),
            },
          });
        },
        () => {
          if (!cancelled) setState({ status: "failed" });
        },
      );
    return () => {
      cancelled = true;
    };
  }, [type, refreshKey]);

  return state;
}

/** 1秒ごとに更新される現在時刻。カウントダウン用 */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/** 受付開始前か */
export function isWaiting(team: Team, now: Date) {
  return now < team.opensAt;
}

export function formatClock(date: Date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** 残り時間を「32:15」(1時間以上なら「1:02:15」)の形にする */
export function formatCountdown(until: Date, now: Date) {
  const total = Math.max(0, Math.ceil((until.getTime() - now.getTime()) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mmss = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return h > 0 ? `${h}:${mmss}` : mmss;
}

/** 謎解きのグループの人数(書き置きの絵の人数)。わからなければ4人 */
export function useGroupSize(): number {
  const state = useMyTeam("mistery");
  return state.status === "ready" && state.team.people > 0 ? state.team.people : 4;
}
