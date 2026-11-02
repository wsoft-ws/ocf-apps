import { RESERVATION_CAPACITY, RESERVATION_SLOT_MINUTES, type Reservation } from "@/api/types";

/**
 * モニターに並べる枠の刻み(分)。予約1件が占有する長さ(RESERVATION_SLOT_MINUTES、
 * ミステリーは60分)とは別物で、こちらは「何時から入れるか」を見せる間隔にすぎない。
 */
export const SLOT_MINUTES = 15;
const SLOT_MS = SLOT_MINUTES * 60000;

export type SlotStatus = "open" | "few" | "full";

export type Slot = { at: Date; remaining: number; status: SlotStatus };

/**
 * typeの予約をatから1件入れる余地がいくつあるか。mantle側の
 * checkReservationSlotCapacityと同じく、[at, at+占有時間)の間の瞬間ごとの同時占有数の
 * 最大値を定員から引く(キャンセル済み/異常の予約は枠を占有しない)。
 * 占有数は予約の開始時刻でしか増えないので、atと窓内の開始時刻だけ調べれば足りる。
 */
function remainingAt(reservations: Reservation[], type: Reservation["type"], at: Date) {
  const durationMs = RESERVATION_SLOT_MINUTES[type] * 60000;
  const start = at.getTime();
  const occupying = reservations
    .filter((r) => r.type === type && r.status !== "canceled" && r.status !== "error")
    .map((r) => new Date(r.visit_at).getTime())
    .filter((t) => !Number.isNaN(t) && t < start + durationMs && t + durationMs > start);

  const instants = [start, ...occupying.filter((t) => t > start)];
  const peak = Math.max(
    0,
    ...instants.map((i) => occupying.filter((t) => t <= i && i < t + durationMs).length),
  );
  return Math.max(0, RESERVATION_CAPACITY[type] - peak);
}

function slotStatus(remaining: number, capacity: number): SlotStatus {
  if (remaining === 0) return "full";
  // 定員1(シューティング)は空きが1組でも「残りわずか」にせず、空きあり/満席の2段階にする。
  if (remaining === 1 && capacity > 1) return "few";
  return "open";
}

/**
 * nowより後の、15分刻みの枠を最終受付(lastAccept, "HH:MM")まで並べる。
 * 最終受付を過ぎていれば空配列。
 */
export function upcomingSlots(
  reservations: Reservation[],
  type: Reservation["type"],
  now: Date,
  lastAccept: string,
): Slot[] {
  const [hour, minute] = lastAccept.split(":").map(Number);
  const last = new Date(now);
  last.setHours(hour, minute, 0, 0);

  const first = new Date(now);
  first.setSeconds(0, 0);
  first.setMinutes(Math.ceil((first.getMinutes() + 1) / SLOT_MINUTES) * SLOT_MINUTES);

  const slots: Slot[] = [];
  for (let t = first.getTime(); t <= last.getTime(); t += SLOT_MS) {
    const at = new Date(t);
    const remaining = remainingAt(reservations, type, at);
    slots.push({ at, remaining, status: slotStatus(remaining, RESERVATION_CAPACITY[type]) });
  }
  return slots;
}
