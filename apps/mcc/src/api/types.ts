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

/** 予約メンバーの呼び方。shootingは「クルー」、misteryは「メンバー」。 */
export const RESERVATION_MEMBER_LABEL: Record<
  (typeof RESERVATION_TYPES)[number],
  string
> = {
  mistery: "メンバー",
  shooting: "クルー",
};

/** 予約番号の接頭辞(MISSION#123 / CASE#123)。 */
export const RESERVATION_CODE_PREFIX: Record<
  (typeof RESERVATION_TYPES)[number],
  string
> = {
  mistery: "CASE",
  shooting: "MISSION",
};

export const reservationSchema = z.object({
  id: z.number(),
  visit_at: z.string(),
  created_at: z.string(),
  issuer: z.string(),
  status: z.enum(RESERVATION_STATUSES),
  type: z.enum(RESERVATION_TYPES),
  // mistery型予約のみ値を持つ(物理テーブル番号・進行チェックポイント)
  table_id: z.number().nullable().optional(),
  checkpoint_id: z.number().nullable().optional(),
  members: z.array(memberSchema).optional(),
});
export type Reservation = z.infer<typeof reservationSchema>;

export const reservationsListSchema = z.array(reservationSchema);
