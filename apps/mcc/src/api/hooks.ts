import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { toast } from "sonner";

import { apiFetch } from "@/api/client";
import {
  type Attendee,
  type AttractionSetting,
  type Collection,
  type Reservation,
  type User,
  attractionSettingsListSchema,
  collectionSchema,
  overallRankingSchema,
  reservationSchema,
  reservationsListSchema,
  userSchema,
  usersListSchema,
} from "@/api/types";
import { recruitmentNoticeText } from "@/lib/recruitment-notice";
import { slipText } from "@/lib/slip";

/** refetchIntervalを渡すと定期的に取り直す(会場モニターのように常設する画面向け)。 */
export function useReservations(refetchInterval?: number) {
  return useQuery({
    queryKey: ["reservations"],
    queryFn: async () =>
      reservationsListSchema.parse(
        await apiFetch<unknown>("/api/reservations"),
      ),
    refetchInterval,
  });
}

/**
 * 予約1件(メンバーと結果を含む)。会場モニターのように常設する画面では
 * refetchIntervalで定期的に取り直し、表示する予約が決まるまではenabled=falseにする。
 */
export function useReservation(
  id: number,
  { refetchInterval, enabled = true }: { refetchInterval?: number; enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: ["reservations", id],
    queryFn: async () =>
      reservationSchema.parse(
        await apiFetch<unknown>(`/api/reservations/${id}`),
      ),
    refetchInterval,
    enabled,
  });
}

// useReservationMutation wraps useMutation with the shared success-toast /
// error-toast / cache-invalidation behavior of the reservation actions.
function useReservationMutation<TData, TVariables>({
  mutationFn,
  invalidateKey,
  successMessage,
}: {
  mutationFn: (variables: TVariables) => Promise<TData>;
  invalidateKey: QueryKey;
  successMessage: string;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => toast.success(successMessage),
    onError: (error) => toast.error(error.message),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: invalidateKey });
      void queryClient.invalidateQueries({ queryKey: ["reservations"] });
    },
  });
}

export function useCreateReservation() {
  return useReservationMutation({
    mutationFn: (input: { visit_at: string; issuer: string; type: string }) =>
      apiFetch<Reservation>("/api/reservations", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    invalidateKey: ["reservations"],
    successMessage: "予約を作成しました。",
  });
}

export function useUpdateReservation(id: number) {
  return useReservationMutation({
    mutationFn: (input: {
      visit_at?: string;
      issuer?: string;
      status?: string;
      table_id?: number;
      checkpoint_id?: number;
    }) =>
      apiFetch<Reservation>(`/api/reservations/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    invalidateKey: ["reservations", id],
    successMessage: "予約を更新しました。",
  });
}

export function useDeleteReservation() {
  return useReservationMutation({
    mutationFn: (id: number) =>
      apiFetch<void>(`/api/reservations/${id}`, { method: "DELETE" }),
    invalidateKey: ["reservations"],
    successMessage: "予約を削除しました。",
  });
}

/** refetchIntervalを渡すと定期的に取り直す(会場モニターのように常設する画面向け)。 */
export function useAttractionSettings(refetchInterval?: number) {
  return useQuery({
    queryKey: ["attraction-settings"],
    queryFn: async () =>
      attractionSettingsListSchema.parse(
        await apiFetch<unknown>("/api/attraction-settings"),
      ),
    refetchInterval,
  });
}

export function useUpdateAttractionSetting() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ type, continuous_operation }: { type: Reservation["type"]; continuous_operation: boolean }) =>
      apiFetch<AttractionSetting>(`/api/attraction-settings/${type}`, {
        method: "PUT",
        body: JSON.stringify({ continuous_operation }),
      }),
    onError: (error) => toast.error(error.message),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ["attraction-settings"] }),
  });
}

export function useAddAttendee(reservationId: number) {
  return useReservationMutation({
    mutationFn: () =>
      apiFetch<Attendee>(`/api/reservations/${reservationId}/attendees`, {
        method: "POST",
      }),
    invalidateKey: ["reservations", reservationId],
    successMessage: "クルーを追加しました。",
  });
}

export function useDeleteAttendee(reservationId: number) {
  return useReservationMutation({
    mutationFn: (attendeeId: number) =>
      apiFetch<void>(`/api/attendees/${attendeeId}`, { method: "DELETE" }),
    invalidateKey: ["reservations", reservationId],
    successMessage: "クルーを削除しました。",
  });
}

export function useAssignAttendeeUser(reservationId: number) {
  return useReservationMutation({
    mutationFn: ({ attendeeId, userId }: { attendeeId: number; userId: number }) =>
      apiFetch<Attendee>(`/api/attendees/${attendeeId}`, {
        method: "PATCH",
        body: JSON.stringify({ user_id: userId }),
      }),
    invalidateKey: ["reservations", reservationId],
    successMessage: "ユーザーを割り当てました。",
  });
}

export function useAssignAttendeePod(reservationId: number) {
  return useReservationMutation({
    mutationFn: ({ attendeeId, podId }: { attendeeId: number; podId: number }) =>
      apiFetch<Attendee>(`/api/attendees/${attendeeId}`, {
        method: "PATCH",
        body: JSON.stringify({ pod_id: podId }),
      }),
    invalidateKey: ["reservations", reservationId],
    successMessage: "Podを割り当てました。",
  });
}

export function useIssueRecruitmentNotice() {
  return useMutation({
    mutationFn: async ({
      reservation,
      attendee,
    }: {
      reservation: Reservation;
      attendee: Attendee;
    }) => {
      const response = await fetch("https://receipt.taiseiue.jp/print", {
        method: "POST",
        headers: { "Content-Type": "text/plain; charset=utf-8" },
        body: recruitmentNoticeText(reservation, attendee),
      });

      if (!response.ok) {
        throw new Error(`印刷サービスへの送信に失敗しました (${response.status})`);
      }
    },
    onSuccess: () => toast.success("採用通知を発行しました。"),
    onError: (error) => toast.error(error.message),
  });
}

export function useIssueSlip() {
  return useMutation({
    mutationFn: async (reservation: Reservation) => {
      const response = await fetch("https://receipt.taiseiue.jp/print", {
        method: "POST",
        headers: { "Content-Type": "text/plain; charset=utf-8" },
        body: slipText(reservation),
      });

      if (!response.ok) {
        throw new Error(`印刷サービスへの送信に失敗しました (${response.status})`);
      }
    },
    onSuccess: () => toast.success("伝票を発行しました。"),
    onError: (error) => toast.error(error.message),
  });
}

/**
 * 全体ランキング。モニター常設で使えるよう数秒ごとに自動更新する(プレイ中の
 * スコア反映が運営画面にそのまま流れる)。limitで表示件数を絞れる。
 */
export function useOverallRanking(limit?: number) {
  return useQuery({
    queryKey: ["ranking", limit ?? null],
    queryFn: async () =>
      overallRankingSchema.parse(
        await apiFetch<unknown>(`/api/ranking${limit ? `?limit=${limit}` : ""}`),
      ),
    refetchInterval: 5000,
  });
}

export function useUsers() {
  return useQuery({
    queryKey: ["users"],
    queryFn: async () => usersListSchema.parse(await apiFetch<unknown>("/api/users")),
  });
}

export function useUser(id: number) {
  return useQuery({
    queryKey: ["users", id],
    queryFn: async () => userSchema.parse(await apiFetch<unknown>(`/api/users/${id}`)),
  });
}

// useUserMutation wraps useMutation with the shared success-toast /
// error-toast / cache-invalidation behavior of the user actions.
function useUserMutation<TData, TVariables>({
  mutationFn,
  invalidateKey,
  successMessage,
}: {
  mutationFn: (variables: TVariables) => Promise<TData>;
  invalidateKey: QueryKey;
  successMessage: string;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => toast.success(successMessage),
    onError: (error) => toast.error(error.message),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: invalidateKey });
      void queryClient.invalidateQueries({ queryKey: ["users"] });
      // 予約詳細はクルーに割り当てられたユーザー情報を埋め込んで表示するため、
      // ユーザー更新時はキャッシュされた予約も合わせて無効化する。
      void queryClient.invalidateQueries({ queryKey: ["reservations"] });
    },
  });
}

export function useCreateUser() {
  return useUserMutation({
    mutationFn: (input: { name: string; high_score?: string; ranked?: boolean; warhead?: number }) =>
      apiFetch<User>("/api/users", { method: "POST", body: JSON.stringify(input) }),
    invalidateKey: ["users"],
    successMessage: "ユーザーを作成しました。",
  });
}

export function useUpdateUser(id: number) {
  return useUserMutation({
    mutationFn: (input: { name?: string; high_score?: string; ranked?: boolean; warhead?: number }) =>
      apiFetch<User>(`/api/users/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    invalidateKey: ["users", id],
    successMessage: "ユーザーを更新しました。",
  });
}

export function useCollection(userId: number) {
  return useQuery({
    queryKey: ["users", userId, "collection"],
    queryFn: async () =>
      collectionSchema.parse(await apiFetch<unknown>(`/api/users/${userId}/collection`)),
  });
}

export function useSetCollection(userId: number) {
  return useUserMutation({
    mutationFn: (debris: string[]) =>
      apiFetch<Collection>(`/api/users/${userId}/collection`, {
        method: "PUT",
        body: JSON.stringify({ debris }),
      }),
    invalidateKey: ["users", userId, "collection"],
    successMessage: "コレクションを更新しました。",
  });
}
