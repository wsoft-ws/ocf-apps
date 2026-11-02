import { BarChart3Icon } from "lucide-react";

import { useReservations } from "@/api/hooks";
import { RESERVATION_TYPE_LABELS, RESERVATION_TYPES, type Reservation } from "@/api/types";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

/** typeごとの色。スケジュール表のRESERVATION_TYPE_CARD_CLASSESと合わせる。 */
const TYPE_BAR_CLASSES: Record<Reservation["type"], string> = {
  shooting: "bg-primary",
  mistery: "bg-violet-500",
};

function dayKey(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function dayLabel(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("ja-JP", {
    month: "long",
    day: "numeric",
    weekday: "short",
  });
}

/**
 * 日ごと・type別のプレイ数(予約1件 x その予約人数)の合計。キャンセル/異常の予約は
 * 実際にプレイしていないので対象外にする(スケジュール表のisCountedと同じ基準)。
 */
function groupPlaysByDay(reservations: Reservation[]) {
  const byDay = new Map<string, Record<Reservation["type"], number>>();
  for (const r of reservations) {
    if (r.status === "canceled" || r.status === "error") continue;
    const visitAt = new Date(r.visit_at);
    if (Number.isNaN(visitAt.getTime())) continue;
    const key = dayKey(visitAt);
    const plays = r.member_count ?? r.members?.length ?? 0;
    const entry = byDay.get(key) ?? { shooting: 0, mistery: 0 };
    entry[r.type] += plays;
    byDay.set(key, entry);
  }
  return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export function DashboardPage() {
  const { data, isPending, isError, error } = useReservations();
  const rows = data ? groupPlaysByDay(data) : [];
  const max = Math.max(1, ...rows.flatMap(([, v]) => RESERVATION_TYPES.map((t) => v[t])));
  const totals = rows.reduce(
    (acc, [, v]) => ({ shooting: acc.shooting + v.shooting, mistery: acc.mistery + v.mistery }),
    { shooting: 0, mistery: 0 },
  );

  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold">
          <BarChart3Icon className="size-5 text-muted-foreground" />
          ダッシュボード
        </h1>
        <p className="text-sm text-muted-foreground">
          シューティング/ミステリーのゲームプレイ数(予約数×予約人数)を日ごとに集計します。
        </p>
      </div>

      {isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-destructive">
          {error.message}
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {RESERVATION_TYPES.map((type) => (
              <div key={type} className="rounded-xl border bg-background p-4 shadow-sm">
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <span className={`size-2 rounded-full ${TYPE_BAR_CLASSES[type]}`} />
                  {RESERVATION_TYPE_LABELS[type]}
                </p>
                <p className="text-2xl font-semibold tabular-nums">{totals[type]}人</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border bg-background p-4 shadow-sm">
            {rows.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">まだ予約がありません。</p>
            ) : (
              <div className="space-y-4">
                {rows.map(([key, counts]) => (
                  <div key={key} className="space-y-1.5">
                    <p className="text-sm font-medium">{dayLabel(key)}</p>
                    {RESERVATION_TYPES.map((type) => (
                      <div key={type} className="flex items-center gap-2">
                        <span className="w-24 shrink-0 text-xs whitespace-nowrap text-muted-foreground">
                          {RESERVATION_TYPE_LABELS[type]}
                        </span>
                        <div className="h-4 flex-1 overflow-hidden rounded-full bg-muted">
                          <div
                            className={`h-full rounded-full ${TYPE_BAR_CLASSES[type]}`}
                            style={{ width: `${(counts[type] / max) * 100}%` }}
                          />
                        </div>
                        <span className="w-10 shrink-0 text-right text-xs tabular-nums">
                          {counts[type]}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>

          {rows.length > 0 && (
            <div className="overflow-hidden rounded-xl border bg-background shadow-sm">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>日付</TableHead>
                    {RESERVATION_TYPES.map((type) => (
                      <TableHead key={type} className="text-right">
                        {RESERVATION_TYPE_LABELS[type]}
                      </TableHead>
                    ))}
                    <TableHead className="text-right">合計</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map(([key, counts]) => (
                    <TableRow key={key}>
                      <TableCell>{dayLabel(key)}</TableCell>
                      {RESERVATION_TYPES.map((type) => (
                        <TableCell key={type} className="text-right tabular-nums">
                          {counts[type]}
                        </TableCell>
                      ))}
                      <TableCell className="text-right font-medium tabular-nums">
                        {counts.shooting + counts.mistery}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
