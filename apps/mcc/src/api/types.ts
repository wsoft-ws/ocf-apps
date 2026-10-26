import { z } from "zod";

export const userSchema = z.object({
  id: z.number(),
  nickname: z.string(),
  high_score: z.string(),
  ranked: z.boolean(),
  warhead: z.number(),
});
export type User = z.infer<typeof userSchema>;

/** 特殊弾頭の種類(0~3)の表示名 */
export const WARHEAD_NAMES = ["Heavy", "Spread", "Linear", "Magnetic"] as const;

export const usersListSchema = z.array(userSchema);

const attendeeSchema = z.object({
  id: z.number(),
  reservation_id: z.number(),
  user_id: z.number().nullable().optional(),
  pod_id: z.number().nullable().optional(),
  user: userSchema.nullable().optional(),
});
export type Attendee = z.infer<typeof attendeeSchema>;

export const reservationSchema = z.object({
  id: z.number(),
  visit_at: z.string(),
  issued_at: z.string(),
  issuer: z.string(),
  attendees: z.array(attendeeSchema).optional(),
});
export type Reservation = z.infer<typeof reservationSchema>;

export const reservationsListSchema = z.array(reservationSchema);
