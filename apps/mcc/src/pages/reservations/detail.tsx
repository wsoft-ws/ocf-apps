import { useState } from "react";
import { useNavigate, useParams } from "react-router";

import {
  useAddAttendee,
  useAssignAttendeePod,
  useAssignAttendeeUser,
  useDeleteAttendee,
  useDeleteReservation,
  useIssueRecruitmentNotice,
  useIssueSlip,
  useReservation,
  useUpdateReservation,
} from "@/api/hooks";
import {
  MISTERY_CHECKPOINT_LABELS,
  RESERVATION_CODE_PREFIX,
  RESERVATION_MEMBER_LABEL,
  RESERVATION_STATUS_LABELS,
  RESERVATION_STATUSES,
  RESERVATION_TYPE_LABELS,
  RESULT_ITEM_NAMES,
  type Attendee,
  type Reservation,
} from "@/api/types";
import { ConfirmActionButton } from "@/components/confirm-action-button";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function toLocalInputValue(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ReservationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const reservationId = Number(id);

  const { data, isPending, isError, error } = useReservation(reservationId);

  if (isPending) return <Skeleton className="h-40 w-full max-w-md" />;
  if (isError) return <p className="text-destructive">{error.message}</p>;

  // dataが確定してから初めてマウントするので、key=idでフォームの初期値を
  // useStateのlazy initializerから直接取れる(useEffectでの同期が不要)。
  return <ReservationDetailForm key={data.id} reservation={data} />;
}

function ReservationDetailForm({ reservation }: { reservation: Reservation }) {
  const reservationId = reservation.id;
  const navigate = useNavigate();

  const [visitAt, setVisitAt] = useState(() =>
    toLocalInputValue(reservation.visit_at),
  );
  const [issuer, setIssuer] = useState(reservation.issuer);
  const [tableId, setTableId] = useState(reservation.table_id?.toString() ?? "");
  const [checkpointId, setCheckpointId] = useState(reservation.checkpoint_id?.toString() ?? "");

  const updateMutation = useUpdateReservation(reservationId);
  const deleteMutation = useDeleteReservation();
  const addAttendeeMutation = useAddAttendee(reservationId);
  const deleteAttendeeMutation = useDeleteAttendee(reservationId);
  const assignUserMutation = useAssignAttendeeUser(reservationId);
  const assignPodMutation = useAssignAttendeePod(reservationId);
  const issueRecruitmentNoticeMutation = useIssueRecruitmentNotice();
  const issueSlipMutation = useIssueSlip();

  const isShooting = reservation.type === "shooting";
  const isMistery = reservation.type === "mistery";
  const memberLabel = RESERVATION_MEMBER_LABEL[reservation.type];
  const codePrefix = RESERVATION_CODE_PREFIX[reservation.type];

  return (
    <div className="max-w-2xl space-y-8">
      <div className="max-w-md space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-xl font-semibold">{codePrefix}#{reservationId}</h1>
          <select
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={reservation.status}
            disabled={updateMutation.isPending}
            onChange={(e) => updateMutation.mutate({ status: e.target.value })}
          >
            {RESERVATION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {RESERVATION_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>
        <p className="text-sm text-muted-foreground">
          {RESERVATION_TYPE_LABELS[reservation.type]} ・ 作成日時: {formatDateTime(reservation.created_at)}
        </p>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            updateMutation.mutate({
              visit_at: new Date(visitAt).toISOString(),
              issuer,
              ...(isMistery && {
                table_id: tableId === "" ? undefined : Number(tableId),
                checkpoint_id: checkpointId === "" ? undefined : Number(checkpointId),
              }),
            });
          }}
        >
          <Field>
            <FieldLabel htmlFor="visit-at">来場日時</FieldLabel>
            <Input
              id="visit-at"
              type="datetime-local"
              required
              value={visitAt}
              onChange={(e) => setVisitAt(e.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="issuer">発行者</FieldLabel>
            <Input
              id="issuer"
              type="text"
              required
              value={issuer}
              onChange={(e) => setIssuer(e.target.value)}
            />
          </Field>
          {isMistery && (
            <>
              <Field>
                <FieldLabel htmlFor="table-id">テーブル番号</FieldLabel>
                <Input
                  id="table-id"
                  type="number"
                  placeholder="未設定"
                  value={tableId}
                  onChange={(e) => setTableId(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="checkpoint-id">チェックポイント</FieldLabel>
                <select
                  id="checkpoint-id"
                  className="h-9 rounded-md border bg-background px-3 text-sm"
                  value={checkpointId}
                  onChange={(e) => setCheckpointId(e.target.value)}
                >
                  <option value="">未設定</option>
                  {MISTERY_CHECKPOINT_LABELS.map((label, value) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}
          <div className="flex gap-2">
            <Button type="submit" disabled={updateMutation.isPending}>
              更新
            </Button>
            {isMistery && (
              <Button
                type="button"
                variant="outline"
                disabled={issueSlipMutation.isPending}
                onClick={() => issueSlipMutation.mutate(reservation)}
              >
                伝票発行
              </Button>
            )}
            <ConfirmActionButton
              triggerLabel="予約を削除"
              triggerVariant="destructive"
              title="この予約を削除しますか?"
              description={`${memberLabel}の情報も合わせて削除されます。この操作は取り消せません。`}
              actionLabel="削除する"
              pending={deleteMutation.isPending}
              onConfirm={() =>
                deleteMutation.mutate(reservationId, {
                  onSuccess: () => navigate("/"),
                })
              }
            />
          </div>
        </form>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-semibold">
          {memberLabel} ({reservation.members?.length ?? 0}名)
        </h2>

        <div className="rounded-xl border bg-background shadow-sm">
            <Table>
              <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>ユーザー</TableHead>
                {isShooting && <TableHead>Pod</TableHead>}
                {isShooting && <TableHead>この回の結果</TableHead>}
                <TableHead className="w-0" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {reservation.members?.length ? (
                reservation.members.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>{a.id}</TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        {a.user && (
                          <span>
                            {a.user.name} (#{a.user.id}, {a.user.high_score})
                          </span>
                        )}
                        <AssignUserForm
                          assigned={!!a.user}
                          pending={assignUserMutation.isPending}
                          onAssign={(userId) =>
                            assignUserMutation.mutate({ attendeeId: a.id, userId })
                          }
                        />
                      </div>
                    </TableCell>
                    {isShooting && (
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          {a.pod_id != null && <span>#{a.pod_id}</span>}
                          <AssignPodForm
                            assigned={a.pod_id != null}
                            pending={assignPodMutation.isPending}
                            onAssign={(podId) =>
                              assignPodMutation.mutate({ attendeeId: a.id, podId })
                            }
                          />
                        </div>
                      </TableCell>
                    )}
                    {isShooting && (
                      <TableCell>
                        <AttendeeResult attendee={a} />
                      </TableCell>
                    )}
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {isShooting && (
                          <Button
                            variant="outline"
                            disabled={issueRecruitmentNoticeMutation.isPending}
                            onClick={() =>
                              issueRecruitmentNoticeMutation.mutate({
                                reservation,
                                attendee: a,
                              })
                            }
                          >
                            採用通知発行
                          </Button>
                        )}
                        <ConfirmActionButton
                          triggerLabel="削除"
                          triggerVariant="outline"
                          title={`この${memberLabel}を削除しますか?`}
                          description="この操作は取り消せません。"
                          actionLabel="削除する"
                          pending={deleteAttendeeMutation.isPending}
                          onConfirm={() => deleteAttendeeMutation.mutate(a.id)}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={isShooting ? 5 : 3} className="text-muted-foreground">
                    {memberLabel}はまだいません。
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <Button
          variant="outline"
          disabled={
            addAttendeeMutation.isPending ||
            (isShooting && (reservation.members?.length ?? 0) >= 3)
          }
          onClick={() => addAttendeeMutation.mutate()}
        >
          {memberLabel}を追加
        </Button>
      </div>
    </div>
  );
}

/**
 * シューティングの結果(score/result)を表示する。
 * Podが割り当てられていない(=まだ実際にプレイしていない)メンバーはscore/resultが
 * DBの初期値(0/{})のまま返ってくるので、それを結果として表示しないよう「—」にする
 * (mantle側のミッション判定がpod_id IS NOT NULLを参加の基準にしているのと揃えている)。
 */
function AttendeeResult({ attendee }: { attendee: Attendee }) {
  if (attendee.pod_id == null) {
    return <span className="text-muted-foreground">—</span>;
  }

  const result = attendee.result ?? {};
  const shotsFired = result.shotsFired;
  const shotsHit = result.shotsHit;
  const items = Object.entries(result).filter(
    ([key, count]) => key !== "shotsFired" && key !== "shotsHit" && count > 0,
  );

  return (
    <div className="flex flex-col gap-1 text-sm">
      {attendee.score != null && <span>スコア: {attendee.score.toLocaleString()}</span>}
      {shotsFired != null && shotsHit != null && (
        <span>
          命中率: {shotsFired > 0 ? `${Math.round((shotsHit / shotsFired) * 100)}%` : "—"} ({shotsHit}/{shotsFired})
        </span>
      )}
      {items.length > 0 && (
        <span className="text-muted-foreground">
          {items.map(([key, count]) => `${RESULT_ITEM_NAMES[key] ?? key}×${count}`).join(", ")}
        </span>
      )}
    </div>
  );
}

function AssignUserForm({
  assigned,
  pending,
  onAssign,
}: {
  assigned: boolean;
  pending: boolean;
  onAssign: (userId: number) => void;
}) {
  const [userId, setUserId] = useState("");

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (userId) onAssign(Number(userId));
      }}
    >
      <Input
        type="number"
        placeholder="ユーザーID"
        className="h-8 w-28"
        required
        value={userId}
        onChange={(e) => setUserId(e.target.value)}
      />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {assigned ? "変更" : "割り当て"}
      </Button>
    </form>
  );
}

function AssignPodForm({
  assigned,
  pending,
  onAssign,
}: {
  assigned: boolean;
  pending: boolean;
  onAssign: (podId: number) => void;
}) {
  const [podId, setPodId] = useState("");

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (podId) onAssign(Number(podId));
      }}
    >
      <Input
        type="number"
        placeholder="Pod ID"
        className="h-8 w-28"
        required
        value={podId}
        onChange={(e) => setPodId(e.target.value)}
      />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {assigned ? "変更" : "割り当て"}
      </Button>
    </form>
  );
}
