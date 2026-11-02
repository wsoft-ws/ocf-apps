import { CalendarDaysIcon, ChevronLeftIcon, ChevronRightIcon, Clock3Icon, PlusIcon, UsersIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";

import { useAttractionSettings, useReservations, useUpdateAttractionSetting } from "@/api/hooks";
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

type Lane = { key: string; label: string; type: Reservation["type"] };

/**
 * スケジュール表の縦レーン。シューティングは窓口1つ、ミステリーは物理テーブル
 * (RESERVATION_CAPACITY.mistery台)ぶんを並べて表示する(「横に7つ」=1+6)。
 */
const LANES: Lane[] = (["shooting", "mistery"] as const).flatMap((type) =>
  Array.from({ length: RESERVATION_CAPACITY[type] }, (_, i) => ({
    key: `${type}-${i + 1}`,
    label: RESERVATION_CAPACITY[type] > 1 ? `${RESERVATION_TYPE_LABELS[type]}${i + 1}` : RESERVATION_TYPE_LABELS[type],
    type,
  })),
);

function isToday(date: Date, today: Date) {
  return (
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate()
  );
}

function startOfDay(date: Date) {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

function addDays(date: Date, delta: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + delta);
  return result;
}

/** 1秒ごとに更新される現在時刻。スケジュール表の「現在時刻の線」に使う。 */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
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

/** キャンセル済み/異常の予約は枠を占有していないので、空き枠判定の対象から外す。 */
function isCounted(reservation: Reservation) {
  return reservation.status !== "canceled" && reservation.status !== "error";
}

/**
 * 予約をレーン(シューティング窓口1つ分、またはミステリーのテーブル1台分)へ割り振る。
 * table_id指定済みのミステリーはそのテーブルのレーンに固定し、未指定(テーブル割り当て
 * 前)のものは、重ならない空きレーンに表示用として仮に詰める(キャンセル済み/異常は
 * 実際には枠を占有しないので、他の予約の配置には影響させない)。
 */
function assignLanes(schedule: ScheduleItem[]) {
  const laneOf = new Map<number, string>();
  const occupied = new Map<string, { start: number; end: number }[]>(LANES.map((lane) => [lane.key, []]));

  const overlapsLane = (key: string, start: number, end: number) =>
    occupied.get(key)!.some((iv) => start < iv.end && end > iv.start);
  const occupy = (key: string, start: number, end: number) => occupied.get(key)!.push({ start, end });

  const sorted = [...schedule].sort((a, b) => a.visitAt.getTime() - b.visitAt.getTime());
  const pending: ScheduleItem[] = [];

  for (const item of sorted) {
    const { reservation, visitAt } = item;
    const counted = isCounted(reservation);
    const start = visitAt.getTime();
    const end = start + RESERVATION_SLOT_MINUTES[reservation.type] * 60000;
    if (reservation.type === "shooting") {
      laneOf.set(reservation.id, "shooting-1");
      if (counted) occupy("shooting-1", start, end);
      continue;
    }
    const tableId = reservation.table_id;
    if (tableId != null && tableId >= 1 && tableId <= RESERVATION_CAPACITY.mistery) {
      const key = `mistery-${tableId}`;
      laneOf.set(reservation.id, key);
      if (counted) occupy(key, start, end);
      continue;
    }
    pending.push(item);
  }

  for (const item of pending) {
    const { reservation, visitAt } = item;
    const start = visitAt.getTime();
    const end = start + RESERVATION_SLOT_MINUTES.mistery * 60000;
    const lane = LANES.find((l) => l.type === "mistery" && !overlapsLane(l.key, start, end));
    const key = lane?.key ?? `mistery-${RESERVATION_CAPACITY.mistery}`;
    laneOf.set(reservation.id, key);
    if (isCounted(reservation)) occupy(key, start, end);
  }

  return laneOf;
}

/**
 * 同じレーンに重なるカードを横に並べて表示するための列割り当て。通常は1レーンに
 * 同時に1件しかないが、キャンセル済み/異常の予約は枠を占有しない(isCounted)ので
 * 同じ時間に同じレーンへ重ねて表示されることがある。重なったまま描くと後勝ちで
 * 下の予約(現在有効なもの)がクリックできなくなるため、重なりがある時だけ分割する。
 */
function layoutOverlaps(items: ScheduleItem[]) {
  const sorted = [...items].sort((a, b) => a.visitAt.getTime() - b.visitAt.getTime());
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
    for (const item of cluster) layout.get(item.reservation.id)!.cols = columnEnds.length;
    cluster = [];
    clusterEnd = -Infinity;
  };

  for (const item of sorted) {
    if (cluster.length > 0 && item.visitAt.getTime() >= clusterEnd) flush();
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, item.visitAt.getTime() + RESERVATION_SLOT_MINUTES[item.reservation.type] * 60000);
  }
  flush();

  return layout;
}

/**
 * typeの予約をatに1件追加したと仮定した場合の、瞬間ごとの同時占有数のピーク
 * (mantle側のcheckReservationSlotCapacityと同じスイープ)。固定レーンへの割り振り
 * (assignLanes)はテーブル未割り当ての予約を時系列の貪欲法で仮配置するだけなので、
 * 「このレーンに重なりがない」ことだけで空き枠を判定すると、他のレーンの空き具合に
 * よっては実際には入る予約を満杯と誤判定してしまう。実際に入室可能かは常にこちらの
 * 全体の同時占有数で判定する。
 */
function peakOccupancyIfAdded(schedule: ScheduleItem[], type: Reservation["type"], at: Date) {
  const slotMs = RESERVATION_SLOT_MINUTES[type] * 60000;
  const bounds: { at: number; delta: number }[] = [
    { at: at.getTime(), delta: 1 },
    { at: at.getTime() + slotMs, delta: -1 },
  ];
  for (const { reservation, visitAt } of schedule) {
    if (reservation.type !== type || !isCounted(reservation)) continue;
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

function DaySchedule({
  reservations,
  day,
  onPrevDay,
  onNextDay,
  onToday,
}: {
  reservations: Reservation[];
  day: Date;
  onPrevDay: () => void;
  onNextDay: () => void;
  onToday: () => void;
}) {
  const now = useNow();
  const isCurrentDay = isToday(now, day);
  const nowTop = ((now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60) / 60) * HOUR_HEIGHT;
  const schedule = reservations
    .map((reservation) => ({ reservation, visitAt: new Date(reservation.visit_at) }))
    .filter(({ visitAt }) => !Number.isNaN(visitAt.getTime()) && isToday(visitAt, day))
    .sort((a, b) => a.visitAt.getTime() - b.visitAt.getTime());
  const laneOf = assignLanes(schedule);
  const itemsByLane = new Map<string, ScheduleItem[]>(LANES.map((lane) => [lane.key, []]));
  for (const item of schedule) itemsByLane.get(laneOf.get(item.reservation.id)!)!.push(item);
  const dayLabel = day.toLocaleDateString("ja-JP", {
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
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label="前の日" onClick={onPrevDay}>
            <ChevronLeftIcon className="size-4" />
          </Button>
          <Button variant="outline" onClick={onToday}>
            今日
          </Button>
          <Button variant="outline" size="icon" aria-label="次の日" onClick={onNextDay}>
            <ChevronRightIcon className="size-4" />
          </Button>
          <span className="text-sm text-muted-foreground">{schedule.length}件</span>
        </div>
      </div>

      <div className="max-h-[calc(100svh-15rem)] min-h-96 overflow-auto">
          <div
            className="grid"
            style={{
              minWidth: `${4.5 + LANES.length * 9.5}rem`,
              gridTemplateColumns: `4.5rem repeat(${LANES.length}, 1fr)`,
            }}
          >
            <div className="sticky top-0 left-0 z-30 border-b bg-background" />
            {LANES.map((lane) => (
              <div
                key={lane.key}
                className="sticky top-0 z-20 flex h-10 items-center justify-center border-b border-l bg-background px-2 text-xs font-medium text-muted-foreground"
              >
                {lane.label}
              </div>
            ))}

            <div className="sticky left-0 z-10 h-[1920px] bg-background">
              {Array.from({ length: 25 }, (_, hour) => (
                <span
                  key={hour}
                  className="absolute right-3 -translate-y-1/2 text-xs tabular-nums text-muted-foreground"
                  style={{ top: hour * HOUR_HEIGHT }}
                >
                  {String(hour).padStart(2, "0")}:00
                </span>
              ))}
              {isCurrentDay && (
                <span
                  className="absolute right-3 -translate-y-1/2 text-xs font-medium tabular-nums text-red-500"
                  style={{ top: nowTop }}
                >
                  {formatTime(now)}
                </span>
              )}
            </div>

            {LANES.map((lane) => (
              <div
                key={lane.key}
                className="relative h-[1920px] border-l bg-[linear-gradient(to_bottom,transparent_calc(100%_-_1px),var(--border)_calc(100%_-_1px))] bg-[length:100%_80px]"
              >
                {Array.from({ length: 24 }, (_, hour) =>
                  [1, 2, 3].map((quarter) => (
                    <div
                      key={`${hour}-${quarter}`}
                      className="absolute inset-x-0 border-t border-dashed border-border/60"
                      style={{ top: hour * HOUR_HEIGHT + quarter * (HOUR_HEIGHT / 4) }}
                    />
                  )),
                )}

                {isCurrentDay && (
                  <div className="absolute inset-x-0 z-20 border-t-2 border-red-500" style={{ top: nowTop }} />
                )}

                {Array.from({ length: 96 }, (_, slot) => {
                  const start = slot * GRID_MINUTES;
                  const slotDate = new Date(day);
                  slotDate.setHours(0, start, 0, 0);

                  const slotMs = RESERVATION_SLOT_MINUTES[lane.type] * 60000;
                  const laneOccupied = itemsByLane
                    .get(lane.key)!
                    .some(({ reservation, visitAt }) => isCounted(reservation) && overlapsSlot(visitAt, slotDate, slotMs));
                  const isFull =
                    laneOccupied || peakOccupancyIfAdded(schedule, lane.type, slotDate) > RESERVATION_CAPACITY[lane.type];

                  if (isFull) return null;

                  return (
                    <Link
                      key={slot}
                      to={`/reservations/new?visit_at=${encodeURIComponent(toLocalInputValue(slotDate))}&type=${lane.type}`}
                      className="absolute inset-x-0 z-0 cursor-pointer transition-colors hover:bg-primary/5 focus-visible:z-20 focus-visible:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      style={{
                        top: `${(start / 60) * HOUR_HEIGHT}px`,
                        height: `${(GRID_MINUTES / 60) * HOUR_HEIGHT}px`,
                      }}
                      aria-label={`${formatTime(slotDate)}から${lane.label}の新規予約を作成`}
                    />
                  );
                })}

                {(() => {
                  const laneItems = itemsByLane.get(lane.key)!;
                  const laneLayout = layoutOverlaps(laneItems);
                  return laneItems.map(({ reservation, visitAt }) => {
                    const minutes = visitAt.getHours() * 60 + visitAt.getMinutes();
                    const top = (minutes / 60) * HOUR_HEIGHT;
                    const height = (RESERVATION_SLOT_MINUTES[reservation.type] / 60) * HOUR_HEIGHT;
                    const attendeeCount = reservation.member_count ?? reservation.members?.length ?? 0;
                    const codePrefix = RESERVATION_CODE_PREFIX[reservation.type];
                    const { col, cols } = laneLayout.get(reservation.id) ?? { col: 0, cols: 1 };

                    return (
                      <Link
                        key={reservation.id}
                        to={`/reservations/${reservation.id}`}
                        className={`absolute z-10 flex items-center gap-2 overflow-hidden rounded-md border px-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${RESERVATION_TYPE_CARD_CLASSES[reservation.type]} ${!isCounted(reservation) ? "opacity-50" : ""}`}
                        style={{
                          top: `${top}px`,
                          height: `${height}px`,
                          left: `calc(${(col / cols) * 100}% + 0.25rem)`,
                          width: `calc(${100 / cols}% - 0.5rem)`,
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
                  });
                })()}
              </div>
            ))}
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

/**
 * アトラクションごとの「随時運行」切り替え。ONにすると会場モニターの「次の空き」が
 * 固定枠の案内の代わりに「随時運行」になる(入場列での随時案内に合わせる運営操作)。
 */
function ContinuousOperationToggles() {
  const { data: settings } = useAttractionSettings();
  const update = useUpdateAttractionSetting();
  const continuousByType = new Map((settings ?? []).map((s) => [s.type, s.continuous_operation]));

  return (
    <div className="flex flex-wrap items-center gap-4 rounded-xl border bg-background px-4 py-3 text-sm shadow-sm">
      {RESERVATION_TYPES.map((type) => (
        <label key={type} className="flex items-center gap-2">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={continuousByType.get(type) ?? false}
            onChange={(e) => update.mutate({ type, continuous_operation: e.target.checked })}
          />
          {RESERVATION_TYPE_LABELS[type]}を随時運行にする
        </label>
      ))}
    </div>
  );
}

export function ReservationsPage() {
  const { data, isPending, isError, error } = useReservations();
  const [day, setDay] = useState(() => startOfDay(new Date()));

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

      <ContinuousOperationToggles />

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
        <DaySchedule
          reservations={data}
          day={day}
          onPrevDay={() => setDay((d) => addDays(d, -1))}
          onNextDay={() => setDay((d) => addDays(d, 1))}
          onToday={() => setDay(startOfDay(new Date()))}
        />
      )}

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Clock3Icon className="size-3.5" />
        シューティングは15分、ミステリーは60分の枠で表示しています。
      </p>
    </div>
  );
}
