import { PlusIcon } from "lucide-react";
import { Link } from "react-router";

import { useReservations } from "@/api/hooks";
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
import { formatDateTime } from "@/lib/format";

export function ReservationsPage() {
  const { data, isPending, isError, error } = useReservations();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">予約一覧</h1>
          <p className="text-sm text-muted-foreground">
            OCFの予約を確認・管理します
          </p>
        </div>
        <Button render={<Link to="/reservations/new" />}>
          <PlusIcon className="size-4" />
          新規予約
        </Button>
      </div>

      <div className="rounded-xl border bg-background shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ID</TableHead>
              <TableHead>来場日時</TableHead>
              <TableHead>発行者</TableHead>
              <TableHead>発行日時</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isPending ? (
              Array.from({ length: 5 }, (_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={4}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : isError ? (
              <TableRow>
                <TableCell colSpan={4} className="text-destructive">
                  {error.message}
                </TableCell>
              </TableRow>
            ) : data.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-muted-foreground">
                  予約はまだありません。
                </TableCell>
              </TableRow>
            ) : (
              data.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <Link
                      to={`/reservations/${r.id}`}
                      className="font-medium hover:underline"
                    >
                      {r.id}
                    </Link>
                  </TableCell>
                  <TableCell>{formatDateTime(r.visit_at)}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {r.issuer}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDateTime(r.issued_at)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
