import { useEffect, useSyncExternalStore } from "react";

import { ensureUser, fetchMyReservation } from "./current-user";

/**
 * 謎解きのエンディングの分岐に使う、自分のシューティング予約。
 * 予約があれば発進許可証を出してシューティングへ、なければPod隊が道を空ける演出で終わる。
 * 勤務予定・チャット・スタッフモードなど複数の画面で使うので、1回の取得を共有する。
 */
export type ShootingBooking =
  | { status: "loading" }
  | { status: "failed" }
  /** 予約なし(キャンセル済み・遊び終わった予約も、これから行く予約がないので「なし」) */
  | { status: "none" }
  | { status: "booked"; at: Date; id: number };

/** doneは、自分のシューティング予約を遊び終えた(status=done) */
type Fetched = { booking: ShootingBooking; done: boolean };

let state: Fetched = { booking: { status: "loading" }, done: false };
let inflight: Promise<void> | null = null;
let fetchedOnce = false;
const listeners = new Set<() => void>();

function set(next: Fetched) {
  state = next;
  for (const listener of listeners) listener();
}

/** 予約を取り直す。予約後にシューティングを遊び終えたか(status=done)もここでわかる */
export function refreshShootingBooking(): Promise<void> {
  inflight ??= ensureUser()
    .then((user) => fetchMyReservation(user.id, "shooting"))
    .then(
      (reservation) => {
        const done = reservation?.status === "done";
        // 遊び終わった予約は、これから行くシューティングがないので「予約なし」として扱う。
        // (発進許可証を出したあとに遊び終えたことは、doneの方で知らせる)
        if (!reservation || done || reservation.status === "canceled" || reservation.status === "error") {
          set({ booking: { status: "none" }, done });
          return;
        }
        set({ booking: { status: "booked", at: new Date(reservation.visit_at), id: reservation.id }, done: false });
      },
      () => {
        // 取り直しに失敗しても、前に取れていた予約はそのまま使う
        if (state.booking.status === "loading") set({ booking: { status: "failed" }, done: false });
      },
    )
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!fetchedOnce) {
    fetchedOnce = true;
    void refreshShootingBooking();
  }
  return () => listeners.delete(listener);
}

const SERVER_STATE: Fetched = { booking: { status: "loading" }, done: false };

export function useShootingBooking(): ShootingBooking {
  return useSyncExternalStore(
    subscribe,
    () => state.booking,
    () => SERVER_STATE.booking,
  );
}

/** 予約したシューティングを遊び終えたか */
export function useShootingDone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => state.done,
    () => false,
  );
}

const POLL_MS = 15000;

/** activeの間、予約を定期的に取り直す(シューティングを遊び終えたのを見つけるため) */
export function useShootingPolling(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => void refreshShootingBooking(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [active]);
}
