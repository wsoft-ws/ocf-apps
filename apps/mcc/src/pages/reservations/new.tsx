import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";

import { useCreateReservation } from "@/api/hooks";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function NewReservationPage() {
  const [searchParams] = useSearchParams();
  const [visitAt, setVisitAt] = useState(() => searchParams.get("visit_at") ?? "");
  const [issuer, setIssuer] = useState("");
  const navigate = useNavigate();

  const mutation = useCreateReservation();

  return (
    <div className="max-w-md space-y-4">
      <h1 className="text-xl font-semibold">新規予約</h1>

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate(
            { visit_at: new Date(visitAt).toISOString(), issuer },
            {
              onSuccess: (reservation) =>
                navigate(`/reservations/${reservation.id}`),
            },
          );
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
        <Button type="submit" disabled={mutation.isPending}>
          作成
        </Button>
      </form>
    </div>
  );
}
