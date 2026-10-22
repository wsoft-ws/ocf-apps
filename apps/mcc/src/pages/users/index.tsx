import { PlusIcon } from "lucide-react";
import { Link } from "react-router";

import { useUsers } from "@/api/hooks";
import { WARHEAD_NAMES } from "@/api/types";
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

export function UsersPage() {
  const { data, isPending, isError, error } = useUsers();

  return (
    <div className="max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">ユーザー一覧</h1>
          <p className="text-sm text-muted-foreground">
            クルーに割り当てるユーザーを管理します
          </p>
        </div>
        <Button className="shrink-0" render={<Link to="/users/new" />}>
          <PlusIcon className="size-4" />
          新規ユーザー
        </Button>
      </div>

      {isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : isError ? (
        <p className="text-destructive">{error.message}</p>
      ) : (
        <div className="rounded-xl border bg-background shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>ニックネーム</TableHead>
                <TableHead>ハイスコア</TableHead>
                <TableHead>ランキング</TableHead>
                <TableHead>特殊弾頭</TableHead>
                <TableHead className="w-0" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.length ? (
                data.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>{user.id}</TableCell>
                    <TableCell>{user.nickname}</TableCell>
                    <TableCell className="tabular-nums">{user.high_score}</TableCell>
                    <TableCell>{user.ranked ? "掲載する" : "掲載しない"}</TableCell>
                    <TableCell>{WARHEAD_NAMES[user.warhead] ?? user.warhead}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        render={<Link to={`/users/${user.id}`} />}
                      >
                        編集
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground">
                    ユーザーはまだいません。
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
