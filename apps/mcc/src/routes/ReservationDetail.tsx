import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import {
  addAttendee,
  deleteAttendee,
  deleteReservation,
  getReservation,
  updateReservation,
  type Reservation,
} from "../api";

function toLocalInputValue(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ReservationDetail() {
  const { id } = useParams({ from: "/reservations/$id" });
  const reservationId = Number(id);

  const { data, isPending, error } = useQuery({
    queryKey: ["reservations", reservationId],
    queryFn: () => getReservation(reservationId),
  });

  if (isPending) return <p className="muted">読み込み中...</p>;
  if (error) return <p className="error">{error.message}</p>;

  // dataが確定してから初めてマウントするので、key=idでフォームの初期値を
  // useStateのlazy initializerから直接取れる(useEffectでの同期が不要)。
  return <ReservationForm key={data.id} reservation={data} />;
}

function ReservationForm({ reservation }: { reservation: Reservation }) {
  const reservationId = reservation.id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [visitAt, setVisitAt] = useState(() => toLocalInputValue(reservation.visit_at));
  const [issuer, setIssuer] = useState(reservation.issuer);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["reservations", reservationId] });
    queryClient.invalidateQueries({ queryKey: ["reservations"] });
  };

  const updateMutation = useMutation({
    mutationFn: () =>
      updateReservation(reservationId, {
        visit_at: new Date(visitAt).toISOString(),
        issuer,
      }),
    onSuccess: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteReservation(reservationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reservations"] });
      navigate({ to: "/" });
    },
  });

  const addAttendeeMutation = useMutation({
    mutationFn: () => addAttendee(reservationId),
    onSuccess: invalidate,
  });

  const deleteAttendeeMutation = useMutation({
    mutationFn: (attendeeId: number) => deleteAttendee(attendeeId),
    onSuccess: invalidate,
  });

  return (
    <>
      <h2>予約 #{reservationId}</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          updateMutation.mutate();
        }}
      >
        <label>
          <span>来場日時</span>
          <input
            type="datetime-local"
            required
            value={visitAt}
            onChange={(e) => setVisitAt(e.target.value)}
          />
        </label>
        <label>
          <span>発行者</span>
          <input
            type="text"
            required
            value={issuer}
            onChange={(e) => setIssuer(e.target.value)}
          />
        </label>
        {updateMutation.error && (
          <p className="error">{updateMutation.error.message}</p>
        )}
        <button type="submit" className="primary" disabled={updateMutation.isPending}>
          更新
        </button>{" "}
        <button
          type="button"
          className="danger"
          disabled={deleteMutation.isPending}
          onClick={() => {
            if (confirm("この予約を削除しますか?")) deleteMutation.mutate();
          }}
        >
          予約を削除
        </button>
      </form>

      <h2>予約者 ({reservation.attendees?.length ?? 0}名)</h2>
      {addAttendeeMutation.error && (
        <p className="error">{addAttendeeMutation.error.message}</p>
      )}
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {reservation.attendees?.map((a) => (
            <tr key={a.id}>
              <td>{a.id}</td>
              <td>
                <button
                  className="danger"
                  disabled={deleteAttendeeMutation.isPending}
                  onClick={() => deleteAttendeeMutation.mutate(a.id)}
                >
                  削除
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        <button
          disabled={addAttendeeMutation.isPending}
          onClick={() => addAttendeeMutation.mutate()}
        >
          予約者を追加
        </button>
      </p>
    </>
  );
}
