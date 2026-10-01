import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { listReservations } from "../api";

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("ja-JP");
}

export function ReservationList() {
  const { data, isPending, error } = useQuery({
    queryKey: ["reservations"],
    queryFn: listReservations,
  });

  if (isPending) return <p className="muted">読み込み中...</p>;
  if (error) return <p className="error">{error.message}</p>;
  if (data.length === 0) return <p className="muted">予約はまだありません。</p>;

  return (
    <table>
      <thead>
        <tr>
          <th>ID</th>
          <th>来場日時</th>
          <th>発行者</th>
          <th>発行日時</th>
        </tr>
      </thead>
      <tbody>
        {data.map((r) => (
          <tr key={r.id}>
            <td>
              <Link to="/reservations/$id" params={{ id: String(r.id) }}>
                {r.id}
              </Link>
            </td>
            <td>{formatDateTime(r.visit_at)}</td>
            <td>{r.issuer}</td>
            <td>{formatDateTime(r.issued_at)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
