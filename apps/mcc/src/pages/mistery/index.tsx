import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ClockIcon, LightbulbIcon, PuzzleIcon } from "lucide-react";
import { cn } from "cn";

import { useReservations } from "@/api/hooks";
import {
  MISTERY_CHECKPOINT_LABELS,
  RESERVATION_CAPACITY,
  RESERVATION_CODE_PREFIX,
  RESERVATION_SLOT_MINUTES,
  RESERVATION_STATUS_LABELS,
  type Reservation,
} from "@/api/types";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

/** 予約一覧を取り直す間隔。geofrontの進捗報告(数秒おき)に追従できる程度にする */
const REFETCH_MS = 5000;
/** 最後のチェックポイント(クリア)。進捗バーの分母 */
const LAST_CHECKPOINT = MISTERY_CHECKPOINT_LABELS.length - 1;
/** 1チームの持ち時間(分)。これを超えたら経過時間を警告色にする */
const TIME_LIMIT_MS = RESERVATION_SLOT_MINUTES.mistery * 60_000;
const TABLES = Array.from({ length: RESERVATION_CAPACITY.mistery }, (_, i) => i + 1);

/** 1秒ごとに現在時刻を更新する(経過時間のカウントアップ用) */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

const toMs = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : null);

/**
 * 経過時間の起点と終点。起点はチームが作業を開始した時刻(geofrontのstarted_at)、
 * まだ報告が無ければ運営がプレイ中にした時刻。終点はクリア/完了した時刻(無ければ現在)。
 */
function elapsedMs(r: Reservation, now: number): number | null {
  const start = r.progress?.started_at ?? toMs(r.playing_at);
  if (start == null) return null;
  const end = r.progress?.cleared_at ?? toMs(r.done_at) ?? now;
  return Math.max(0, end - start);
}

function formatElapsed(ms: number) {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
}

const isValidTable = (id: number | null | undefined): id is number =>
  id != null && id >= 1 && id <= RESERVATION_CAPACITY.mistery;

/** 同じテーブルに複数のプレイ中チームがいる場合は、あとから始めた方を出す */
const startedLater = (a: Reservation, b: Reservation) =>
  (toMs(b.playing_at) ?? 0) - (toMs(a.playing_at) ?? 0);

function TeamStats({ reservation, now }: { reservation: Reservation; now: number }) {
  const checkpoint = reservation.checkpoint_id ?? 0;
  const label = MISTERY_CHECKPOINT_LABELS[checkpoint] ?? `チェックポイント${checkpoint}`;
  const elapsed = elapsedMs(reservation, now);
  const hints = reservation.progress?.hints_used?.length ?? 0;
  const cleared = checkpoint >= LAST_CHECKPOINT;
  const overtime = !cleared && elapsed != null && elapsed > TIME_LIMIT_MS;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <ClockIcon className="size-3" />
            経過時間
          </p>
          <p className={cn("text-2xl font-semibold tabular-nums", overtime && "text-destructive")}>
            {elapsed == null ? "--:--" : formatElapsed(elapsed)}
          </p>
        </div>
        <div>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <LightbulbIcon className="size-3" />
            ヒント
          </p>
          <p className="text-2xl font-semibold tabular-nums">{hints}回</p>
        </div>
      </div>
      <div className="space-y-1">
        <div className="flex items-baseline justify-between gap-2 text-sm">
          <span className="font-medium">{label}</span>
          <span className="text-xs tabular-nums text-muted-foreground">
            {checkpoint}/{LAST_CHECKPOINT}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div
            className={cn("h-full rounded-full", cleared ? "bg-emerald-500" : "bg-violet-500")}
            style={{ width: `${(checkpoint / LAST_CHECKPOINT) * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function TeamHeader({ reservation }: { reservation: Reservation }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Link to={`/reservations/${reservation.id}`} className="text-sm font-medium hover:underline">
        {RESERVATION_CODE_PREFIX.mistery}#{reservation.id}
      </Link>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span>{formatTime(reservation.visit_at)}〜</span>
        {reservation.member_count != null && <span>{reservation.member_count}名</span>}
        <Badge variant={reservation.status === "playing" ? "default" : "secondary"}>
          {RESERVATION_STATUS_LABELS[reservation.status]}
        </Badge>
      </div>
    </div>
  );
}

function TableCard({
  table,
  playing,
  next,
  now,
}: {
  table: number;
  playing: Reservation | undefined;
  next: Reservation | undefined;
  now: number;
}) {
  return (
    <div
      className={cn(
        "space-y-3 rounded-xl border bg-background p-4 shadow-sm",
        playing && "border-violet-500/40",
      )}
    >
      <p className="text-sm font-semibold">テーブル{table}</p>
      {playing ? (
        <>
          <TeamHeader reservation={playing} />
          <TeamStats reservation={playing} now={now} />
        </>
      ) : (
        <div className="py-6 text-center text-sm text-muted-foreground">
          <p>空き</p>
          {next && (
            <p className="mt-1 text-xs">
              次:{" "}
              <Link to={`/reservations/${next.id}`} className="hover:underline">
                {RESERVATION_CODE_PREFIX.mistery}#{next.id}
              </Link>{" "}
              {formatTime(next.visit_at)}〜
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * 謎解き(ミステリー)のテーブルごとの状況。プレイ中のチームについて、経過時間・
 * 現在の進捗(チェックポイント)・ヒントを使った回数を出す。進捗とヒントはgeofrontが
 * 予約へ報告した値(数秒おきに自動更新)。
 */
export function MisteryPage() {
  const { data, isPending, isError, error } = useReservations(REFETCH_MS);
  const now = useNow();

  const mistery = (data ?? []).filter((r) => r.type === "mistery");
  const playing = mistery.filter((r) => r.status === "playing").sort(startedLater);
  const playingByTable = new Map<number, Reservation>();
  for (const r of playing) {
    if (isValidTable(r.table_id) && !playingByTable.has(r.table_id)) playingByTable.set(r.table_id, r);
  }
  const unassigned = playing.filter((r) => !isValidTable(r.table_id));

  // 空いているテーブルには、そのテーブルに割り当て済みで次に来る受付済みのチームを出す
  const todayStart = new Date(now).setHours(0, 0, 0, 0);
  const nextByTable = new Map<number, Reservation>();
  for (const r of mistery
    .filter((r) => r.status === "accepted" && new Date(r.visit_at).getTime() >= todayStart)
    .sort((a, b) => a.visit_at.localeCompare(b.visit_at))) {
    if (isValidTable(r.table_id) && !nextByTable.has(r.table_id)) nextByTable.set(r.table_id, r);
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold">
          <PuzzleIcon className="size-5 text-muted-foreground" />
          謎解き管理
        </h1>
        <p className="text-sm text-muted-foreground">
          テーブルごとに、プレイ中のチームの経過時間・現在の進捗・ヒントを使った回数を表示します(
          {REFETCH_MS / 1000}秒ごとに自動更新)。
        </p>
      </div>

      {isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {TABLES.map((t) => (
            <Skeleton key={t} className="h-48 w-full" />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-destructive">
          {error.message}
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {TABLES.map((t) => (
              <TableCard key={t} table={t} playing={playingByTable.get(t)} next={nextByTable.get(t)} now={now} />
            ))}
          </div>

          {unassigned.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-semibold">テーブル未割り当てのプレイ中チーム</h2>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {unassigned.map((r) => (
                  <div key={r.id} className="space-y-3 rounded-xl border border-dashed bg-background p-4 shadow-sm">
                    <TeamHeader reservation={r} />
                    <TeamStats reservation={r} now={now} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
