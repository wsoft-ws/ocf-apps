import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";

import { apiFetch } from "@/api/client";
import { useCreateReservation } from "@/api/hooks";
import { RESERVATION_MEMBER_LABEL, RESERVATION_TYPE_LABELS, RESERVATION_TYPES } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { getStoredIssuer } from "@/lib/issuer";

const MAX_CREW_COUNT = 3;

export function NewReservationPage() {
  const [searchParams] = useSearchParams();
  const [visitAt, setVisitAt] = useState(() => searchParams.get("visit_at") ?? "");
  const [type, setType] = useState<(typeof RESERVATION_TYPES)[number]>(() =>
    searchParams.get("type") === "mistery" ? "mistery" : "shooting",
  );
  const [crewCount, setCrewCount] = useState(0);
  const navigate = useNavigate();

  const mutation = useCreateReservation();
  // shootingは1チーム最大3名。misteryは上限なし。
  const maxCrewCount = type === "shooting" ? MAX_CREW_COUNT : undefined;

  return (
    <div className="max-w-md space-y-4">
      <h1 className="text-xl font-semibold">新規予約</h1>

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate(
            { visit_at: new Date(visitAt).toISOString(), issuer: getStoredIssuer(), type },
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
                      : `${RESERVATION_MEMBER_LABEL[type]}の追加に失敗しました。`,
                  );
                }
                navigate(`/reservations/${reservation.id}`);
              },
            },
          );
        }}
      >
        <Field>
          <FieldLabel htmlFor="type">アトラクション</FieldLabel>
          <select
            id="type"
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={type}
            onChange={(e) => setType(e.target.value as (typeof RESERVATION_TYPES)[number])}
          >
            {RESERVATION_TYPES.map((t) => (
              <option key={t} value={t}>
                {RESERVATION_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </Field>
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
          <FieldLabel htmlFor="crew-count">{RESERVATION_MEMBER_LABEL[type]}人数</FieldLabel>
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
              max={maxCrewCount}
              className="w-20 text-center"
              value={crewCount}
              onChange={(e) => {
                const value = Math.max(0, Number(e.target.value) || 0);
                setCrewCount(maxCrewCount != null ? Math.min(maxCrewCount, value) : value);
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={maxCrewCount != null && crewCount >= maxCrewCount}
              onClick={() =>
                setCrewCount((c) => (maxCrewCount != null ? Math.min(maxCrewCount, c + 1) : c + 1))
              }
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
