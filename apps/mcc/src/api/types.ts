import { z } from "zod";

export const attendeeSchema = z.object({
  id: z.number(),
  reservation_id: z.number(),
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
