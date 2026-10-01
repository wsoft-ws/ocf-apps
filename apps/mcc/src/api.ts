declare global {
  interface Window {
    __MCC_CONFIG__?: { apiBaseUrl?: string };
  }
}

const API_BASE_URL = window.__MCC_CONFIG__?.apiBaseUrl ?? "";

export type Attendee = {
  id: number;
  reservation_id: number;
};

export type Reservation = {
  id: number;
  visit_at: string;
  issued_at: string;
  issuer: string;
  attendees?: Attendee[];
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `request failed: ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export function listReservations() {
  return request<Reservation[]>("/reservations");
}

export function getReservation(id: number) {
  return request<Reservation>(`/reservations/${id}`);
}

export function createReservation(input: { visit_at: string; issuer: string }) {
  return request<Reservation>("/reservations", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateReservation(
  id: number,
  input: { visit_at?: string; issuer?: string },
) {
  return request<Reservation>(`/reservations/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteReservation(id: number) {
  return request<void>(`/reservations/${id}`, { method: "DELETE" });
}

export function addAttendee(reservationId: number) {
  return request<Attendee>(`/reservations/${reservationId}/attendees`, {
    method: "POST",
  });
}

export function deleteAttendee(id: number) {
  return request<void>(`/attendees/${id}`, { method: "DELETE" });
}
