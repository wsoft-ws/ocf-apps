import { CalendarDaysIcon, Clock3Icon, PlusIcon, UsersIcon } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import { useReservations } from "@/api/hooks";
import {
  RESERVATION_CAPACITY,
  RESERVATION_CODE_PREFIX,
  RESERVATION_SLOT_MINUTES,
  RESERVATION_TYPE_LABELS,
  RESERVATION_TYPES,
  type Reservation,
} from "@/api/types";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const HOUR_HEIGHT = 80;
// スケジュール表の「新規予約」クリック用グリッドの粒度(分)。シューティングの枠幅
// (RESERVATION_SLOT_MINUTES.shooting)と同じ最小値に合わせてある。
const GRID_MINUTES = 15;

/** 予約カードのtype別の色(スケジュール表で一目でmistery/shootingを区別するため)。 */
const RESERVATION_TYPE_CARD_CLASSES: Record<"mistery" | "shooting", string> = {
  shooting: "border-primary/20 bg-primary/10 hover:bg-primary/20",
  mistery: "border-violet-500/30 bg-violet-500/10 hover:bg-violet-500/20",
};

function isToday(date: Date, today: Date) {
  return (
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate()
  );
}

function formatTime(date: Date) {
  return date.toLocaleTimeString("ja-JP", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function toLocalInputValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

type ScheduleItem = { reservation: Reservation; visitAt: Date };

function overlapsSlot(a: Date, b: Date, slotMs: number) {
  const start = a.getTime();
  const otherStart = b.getTime();
  return start < otherStart + slotMs && start + slotMs > otherStart;
}

/**
 * typeの予約をatに1件追加したと仮定した場合の、瞬間ごとの同時占有数のピーク
 * (mantle側のcheckReservationSlotCapacityと同じスイープ)。重なる予約の件数を
 * そのまま合計すると、互いには重ならない予約同士をまとめて数えてしまい、実際には
 * 空きがあるのに満杯と誤判定するため。
 */
function peakOccupancyIfAdded(schedule: ScheduleItem[], type: Reservation["type"], at: Date) {
  const slotMs = RESERVATION_SLOT_MINUTES[type] * 60000;
  const bounds: { at: number; delta: number }[] = [
    { at: at.getTime(), delta: 1 },
    { at: at.getTime() + slotMs, delta: -1 },
  ];
  for (const { reservation, visitAt } of schedule) {
    // mantle側のcheckReservationSlotCapacityと同じく、キャンセル済み/異常の予約は
    // 枠を占有していないので稼働率に数えない。
    if (reservation.type !== type) continue;
    if (reservation.status === "canceled" || reservation.status === "error") continue;
    if (!overlapsSlot(visitAt, at, slotMs)) continue;
    bounds.push({ at: visitAt.getTime(), delta: 1 }, { at: visitAt.getTime() + slotMs, delta: -1 });
  }
  bounds.sort((a, b) => (a.at !== b.at ? a.at - b.at : a.delta - b.delta));

  let occupancy = 0;
  let peak = 0;
  for (const b of bounds) {
    occupancy += b.delta;
    peak = Math.max(peak, occupancy);
  }
  return peak;
}

/**
 * 同じ枠に重なる予約を横に並べて表示するための列割り当て。misteryは最大5件まで
 * 同時に重なり得るので、重なっているもの同士をグループ化してグループ内で等分する
 * (重ならない予約まで含めて等分すると枠がどんどん狭くなってしまうため)。
 */
function layoutColumns(schedule: ScheduleItem[]) {
  const sorted = [...schedule].sort((a, b) => a.visitAt.getTime() - b.visitAt.getTime());
  const layout = new Map<number, { col: number; cols: number }>();

  let cluster: ScheduleItem[] = [];
  let clusterEnd = -Infinity;

  const flush = () => {
    if (cluster.length === 0) return;
    const columnEnds: number[] = [];
    for (const item of cluster) {
      let col = columnEnds.findIndex((end) => end <= item.visitAt.getTime());
      if (col === -1) {
        col = columnEnds.length;
        columnEnds.push(0);
      }
      columnEnds[col] = item.visitAt.getTime() + RESERVATION_SLOT_MINUTES[item.reservation.type] * 60000;
      layout.set(item.reservation.id, { col, cols: 0 });
    }
    for (const item of cluster) {
      layout.get(item.reservation.id)!.cols = columnEnds.length;
    }
    cluster = [];
    clusterEnd = -Infinity;
  };

  for (const item of sorted) {
    if (cluster.length > 0 && item.visitAt.getTime() >= clusterEnd) flush();
    cluster.push(item);
    clusterEnd = Math.max(
      clusterEnd,
      item.visitAt.getTime() + RESERVATION_SLOT_MINUTES[item.reservation.type] * 60000,
    );
  }
  flush();

  return layout;
}

function DaySchedule({ reservations }: { reservations: Reservation[] }) {
  const [today] = useState(() => new Date());
  const schedule = reservations
    .map((reservation) => ({ reservation, visitAt: new Date(reservation.visit_at) }))
    .filter(({ visitAt }) => !Number.isNaN(visitAt.getTime()) && isToday(visitAt, today))
    .sort((a, b) => a.visitAt.getTime() - b.visitAt.getTime());
  const layout = layoutColumns(schedule);
  const dayLabel = today.toLocaleDateString("ja-JP", {
    month: "long",
    day: "numeric",
    weekday: "short",
  });

  return (
    <section className="overflow-hidden rounded-xl border bg-background shadow-sm">
      <div className="flex items-center justify-between border-b px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <CalendarDaysIcon className="size-4 text-muted-foreground" />
          <h2 className="font-medium">{dayLabel} のスケジュール</h2>
        </div>
        <span className="text-sm text-muted-foreground">{schedule.length}件</span>
      </div>

      <div className="max-h-[calc(100svh-15rem)] min-h-96 overflow-y-auto">
          <div className="grid min-w-[34rem] grid-cols-[4.5rem_1fr]">
            <div className="sticky top-0 z-20 border-b bg-background" />
            <div className="sticky top-0 z-20 flex h-10 items-center border-b bg-background px-3 text-xs text-muted-foreground">
              来場予約（シューティング15分 / ミステリー60分）
            </div>

            <div className="relative h-[1920px]">
              {Array.from({ length: 25 }, (_, hour) => (
                <span
                  key={hour}
                  className="absolute right-3 -translate-y-1/2 text-xs tabular-nums text-muted-foreground"
                  style={{ top: hour * HOUR_HEIGHT }}
                >
                  {String(hour).padStart(2, "0")}:00
                </span>
              ))}
            </div>

            <div className="relative h-[1920px] border-l bg-[linear-gradient(to_bottom,transparent_calc(100%_-_1px),var(--border)_calc(100%_-_1px))] bg-[length:100%_80px]">
              {Array.from({ length: 24 }, (_, hour) =>
                [1, 2, 3].map((quarter) => (
                  <div
                    key={`${hour}-${quarter}`}
                    className="absolute inset-x-0 border-t border-dashed border-border/60"
                    style={{ top: hour * HOUR_HEIGHT + quarter * (HOUR_HEIGHT / 4) }}
                  />
                )),
              )}

              {Array.from({ length: 96 }, (_, slot) => {
                const start = slot * GRID_MINUTES;
                const slotDate = new Date(today);
                slotDate.setHours(0, start, 0, 0);

                // typeごとの容量が両方埋まっている枠だけ新規作成リンクを隠す
                // (例: misteryが5件埋まっていてもshootingがまだ空いていればクリックできる)。
                const isFull = RESERVATION_TYPES.every(
                  (t) => peakOccupancyIfAdded(schedule, t, slotDate) > RESERVATION_CAPACITY[t],
                );

                if (isFull) return null;

                return (
                  <Link
                    key={slot}
                    to={`/reservations/new?visit_at=${encodeURIComponent(toLocalInputValue(slotDate))}`}
                    className="absolute inset-x-0 z-0 cursor-pointer transition-colors hover:bg-primary/5 focus-visible:z-20 focus-visible:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    style={{
                      top: `${(start / 60) * HOUR_HEIGHT}px`,
                      height: `${(GRID_MINUTES / 60) * HOUR_HEIGHT}px`,
                    }}
                    aria-label={`${formatTime(slotDate)}から新規予約を作成`}
                  />
                );
              })}

              {schedule.map(({ reservation, visitAt }) => {
                const minutes = visitAt.getHours() * 60 + visitAt.getMinutes();
                const top = (minutes / 60) * HOUR_HEIGHT;
                const height = (RESERVATION_SLOT_MINUTES[reservation.type] / 60) * HOUR_HEIGHT;
                const attendeeCount = reservation.members?.length ?? 0;
                const codePrefix = RESERVATION_CODE_PREFIX[reservation.type];
                const { col, cols } = layout.get(reservation.id) ?? { col: 0, cols: 1 };

                return (
                  <Link
                    key={reservation.id}
                    to={`/reservations/${reservation.id}`}
                    className={`absolute z-10 flex items-center gap-2 overflow-hidden rounded-md border px-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${RESERVATION_TYPE_CARD_CLASSES[reservation.type]}`}
                    style={{
                      top: `${top}px`,
                      height: `${height}px`,
                      left: `calc(${(col / cols) * 100}% + 0.5rem)`,
                      width: `calc(${100 / cols}% - 1rem)`,
                    }}
                    aria-label={`${formatTime(visitAt)}、${RESERVATION_TYPE_LABELS[reservation.type]}、${codePrefix}#${reservation.id}、${reservation.issuer}`}
                  >
                    <time className="shrink-0 font-medium tabular-nums">{formatTime(visitAt)}</time>
                    <span className="truncate">{codePrefix}#{reservation.id}</span>
                    {cols === 1 && <span className="truncate text-muted-foreground">{reservation.issuer}</span>}
                    <span className="ml-auto flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                      <UsersIcon className="size-3" />
                      {attendeeCount}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

      {schedule.length === 0 && (
        <p className="border-t px-4 py-3 text-center text-sm text-muted-foreground">
          空いている枠をクリックして、新規予約を作成できます。
        </p>
      )}
    </section>
  );
}

export function ReservationsPage() {
  const { data, isPending, isError, error } = useReservations();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">本日の予約</h1>
          <p className="text-sm text-muted-foreground">OCFの今日一日の予定を確認・管理します</p>
        </div>
        <Button className="shrink-0" render={<Link to="/reservations/new" />}>
          <PlusIcon className="size-4" />
          新規予約
        </Button>
      </div>

      {isPending ? (
        <div className="space-y-3 rounded-xl border bg-background p-5 shadow-sm">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-96 w-full" />
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-destructive">
          {error.message}
        </div>
      ) : (
        <DaySchedule reservations={data} />
      )}

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Clock3Icon className="size-3.5" />
        シューティングは15分、ミステリーは60分の枠で表示しています。
      </p>
    </div>
  );
}
