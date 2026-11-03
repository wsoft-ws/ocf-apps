import { RefreshCwIcon, TrophyIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";

import { useOverallRanking } from "@/api/hooks";
import { type RankingEntry, rankingEntryKey } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Board = "overall" | "daily";

const BOARDS: { board: Board; label: string }[] = [
  { board: "overall", label: "総合" },
  { board: "daily", label: "今日" },
];

function formatScore(highScore: string) {
  const n = Number(highScore);
  return Number.isNaN(n) ? highScore : n.toLocaleString("ja-JP");
}

/** 上位3位の色(金・銀・銅)。順位バッジと表彰台カードで共有する。 */
const MEDAL_CLASSES: Record<number, string> = {
  1: "bg-amber-400/20 text-amber-700 ring-amber-400/40",
  2: "bg-slate-400/20 text-slate-600 ring-slate-400/40",
  3: "bg-orange-500/15 text-orange-700 ring-orange-500/30",
};

function RankBadge({ rank }: { rank: number }) {
  return (
    <span
      className={cn(
        "inline-flex size-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums ring-1 ring-inset",
        MEDAL_CLASSES[rank] ?? "bg-muted text-muted-foreground ring-transparent",
      )}
    >
      {rank}
    </span>
  );
}

/** ゲストはユーザーIDが無いので、クルーIDを添えて区別する */
function EntryId({ entry }: { entry: RankingEntry }) {
  return <>{entry.guest ? `クルー ${entry.id}` : `ID ${entry.id}`}</>;
}

function Podium({ entries }: { entries: RankingEntry[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {entries.map((entry) => (
        <div
          key={rankingEntryKey(entry)}
          className={cn(
            "flex items-center gap-3 rounded-xl border bg-background p-4 shadow-sm",
            entry.rank === 1 && "ring-1 ring-amber-400/40",
          )}
        >
          <RankBadge rank={entry.rank} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{entry.name}</p>
            <p className="text-xs text-muted-foreground">
              <EntryId entry={entry} />
            </p>
          </div>
          <p className="shrink-0 text-lg font-semibold tabular-nums">
            {formatScore(entry.high_score)}
          </p>
        </div>
      ))}
    </div>
  );
}

export function RankingPage() {
  const [board, setBoard] = useState<Board>("overall");
  const { data, isPending, isError, error, isFetching } = useOverallRanking();

  const entries = data ? (board === "overall" ? data.overall : data.daily) : [];
  const top = entries.slice(0, 3);
  const rest = entries.slice(3);

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            <TrophyIcon className="size-5 text-amber-500" />
            スコアランキング
          </h1>
          <p className="text-sm text-muted-foreground">
            シューティングのハイスコア上位です。ユーザー未登録で遊んだクルーも「ゲスト」として1プレイずつ載ります。数秒ごとに自動更新します。
          </p>
        </div>
        {data && (
          <span className="shrink-0 text-sm text-muted-foreground">
            掲載 {data.total}人{data.guests ? ` + ゲスト ${data.guests}件` : ""}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-4">
        <div className="inline-flex rounded-lg border bg-background p-0.5">
          {BOARDS.map(({ board: b, label }) => (
            <Button
              key={b}
              type="button"
              size="sm"
              variant={board === b ? "default" : "ghost"}
              onClick={() => setBoard(b)}
            >
              {label}
            </Button>
          ))}
        </div>
        {isFetching && (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <RefreshCwIcon className="size-3.5 animate-spin" />
            更新中
          </span>
        )}
      </div>

      {isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-destructive">
          {error.message}
        </div>
      ) : entries.length === 0 ? (
        <p className="rounded-xl border bg-background px-4 py-8 text-center text-sm text-muted-foreground shadow-sm">
          {board === "daily"
            ? "今日はまだスコアの記録がありません。"
            : "まだランキングに掲載されているプレイヤーがいません。"}
        </p>
      ) : (
        <div className="space-y-4">
          <Podium entries={top} />
          {rest.length > 0 && (
            <div className="rounded-xl border bg-background shadow-sm">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-0">順位</TableHead>
                    <TableHead>プレイヤー</TableHead>
                    <TableHead className="text-right">スコア</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rest.map((entry) => (
                    <TableRow key={rankingEntryKey(entry)}>
                      <TableCell>
                        <RankBadge rank={entry.rank} />
                      </TableCell>
                      <TableCell>
                        <span className="font-medium">{entry.name}</span>
                        <span className="ml-2 text-xs text-muted-foreground">
                          <EntryId entry={entry} />
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatScore(entry.high_score)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
