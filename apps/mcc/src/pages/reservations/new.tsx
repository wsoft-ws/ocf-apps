import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";

import { apiFetch } from "@/api/client";
import { useCreateReservation } from "@/api/hooks";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { getStoredIssuer } from "@/lib/issuer";

const MAX_CREW_COUNT = 3;

export function NewReservationPage() {
  const [searchParams] = useSearchParams();
  const [visitAt, setVisitAt] = useState(() => searchParams.get("visit_at") ?? "");
  const [crewCount, setCrewCount] = useState(0);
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
            { visit_at: new Date(visitAt).toISOString(), issuer: getStoredIssuer() },
            {
              onSuccess: async (reservation) => {
                try {
                  await Promise.all(
                    Array.from({ length: crewCount }, () =>
                      apiFetch(`/api/reservations/${reservation.id}/attendees`, {
                        method: "POST",
                      }),
                    ),
                  );
                } catch (error) {
                  toast.error(
                    error instanceof Error
                      ? error.message
                      : "クルーの追加に失敗しました。",
                  );
                }
                navigate(`/reservations/${reservation.id}`);
              },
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
          <FieldLabel htmlFor="crew-count">クルー人数</FieldLabel>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={crewCount <= 0}
              onClick={() => setCrewCount((c) => c - 1)}
            >
              -
            </Button>
            <Input
              id="crew-count"
              type="number"
              min={0}
              max={MAX_CREW_COUNT}
              className="w-20 text-center"
              value={crewCount}
              onChange={(e) =>
                setCrewCount(Math.min(MAX_CREW_COUNT, Math.max(0, Number(e.target.value) || 0)))
              }
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={crewCount >= MAX_CREW_COUNT}
              onClick={() => setCrewCount((c) => Math.min(MAX_CREW_COUNT, c + 1))}
            >
              +
            </Button>
          </div>
        </Field>
        <Button type="submit" disabled={mutation.isPending}>
          作成
        </Button>
      </form>
    </div>
  );
}
