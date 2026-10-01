import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { createReservation } from "../api";

export function NewReservation() {
  const [visitAt, setVisitAt] = useState("");
  const [issuer, setIssuer] = useState("");
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () =>
      createReservation({
        visit_at: new Date(visitAt).toISOString(),
        issuer,
      }),
    onSuccess: (reservation) => {
      queryClient.invalidateQueries({ queryKey: ["reservations"] });
      navigate({ to: "/reservations/$id", params: { id: String(reservation.id) } });
    },
  });

  return (
    <>
      <h2>新規予約</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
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
        {mutation.error && <p className="error">{mutation.error.message}</p>}
        <button type="submit" className="primary" disabled={mutation.isPending}>
          作成
        </button>
      </form>
    </>
  );
}
