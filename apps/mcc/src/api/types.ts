import { z } from "zod";

export const userSchema = z.object({
  id: z.number(),
  name: z.string(),
  high_score: z.string(),
  ranked: z.boolean(),
  warhead: z.number(),
});
export type User = z.infer<typeof userSchema>;

/** 特殊弾頭の種類(0~3)の表示名 */
export const WARHEAD_NAMES = ["Heavy", "Spread", "Linear", "Magnetic"] as const;

export const usersListSchema = z.array(userSchema);

const memberSchema = z.object({
  id: z.number(),
  reserv_id: z.number(),
  user_id: z.number().nullable().optional(),
  pod_id: z.number().nullable().optional(),
  user: userSchema.nullable().optional(),
});
export type Attendee = z.infer<typeof memberSchema>;

export const RESERVATION_STATUSES = [
  "accepted",
  "playing",
  "done",
  "canceled",
  "error",
] as const;
export const RESERVATION_STATUS_LABELS: Record<
  (typeof RESERVATION_STATUSES)[number],
  string
> = {
  accepted: "受付済み",
  playing: "プレイ中",
  done: "完了",
  canceled: "キャンセル",
  error: "異常",
};

export const RESERVATION_TYPES = ["mistery", "shooting"] as const;
export const RESERVATION_TYPE_LABELS: Record<
  (typeof RESERVATION_TYPES)[number],
  string
> = {
  mistery: "ミステリー",
  shooting: "シューティング",
};

export const reservationSchema = z.object({
  id: z.number(),
  visit_at: z.string(),
  created_at: z.string(),
  issuer: z.string(),
  status: z.enum(RESERVATION_STATUSES),
  type: z.enum(RESERVATION_TYPES),
  members: z.array(memberSchema).optional(),
});
export type Reservation = z.infer<typeof reservationSchema>;

export const reservationsListSchema = z.array(reservationSchema);
