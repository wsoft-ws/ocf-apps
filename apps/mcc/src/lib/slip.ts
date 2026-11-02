import { type Reservation } from "@/api/types";

const padID = (id: number, length: number) => String(id).padStart(length, "0");

export function slipText(reservation: Reservation) {
  const teamID = padID(reservation.id, 3);

  return `{align:center}
^^OCF RECRUITMENT SLIP
{width:auto; border:none}
---
^^TEAM ID
^^^^G\\-${teamID}

=`;
}
