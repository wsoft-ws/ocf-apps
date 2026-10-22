package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"testing"
)

func TestUserCRUDAndAssignment(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	// Create
	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{
		"nickname": "alice",
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("create: expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	var created User
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decode create response: %v", err)
	}
	if created.Nickname != "alice" || created.HighScore != 0 || !created.Ranked || created.Warhead != 0 {
		t.Fatalf("unexpected created user: %+v", created)
	}

	// List
	rec = doJSON(t, mux, http.MethodGet, "/api/users", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("list: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var list []User
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list response: %v", err)
	}
	if len(list) != 1 {
		t.Fatalf("expected 1 user, got %d", len(list))
	}

	// Update (nickname + bigint high score + ranking opt-out + warhead)
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", created.ID), map[string]any{
		"nickname":   "alice2",
		"high_score": "9223372036854775807",
		"ranked":     false,
		"warhead":    3,
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("update: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var updated User
	if err := json.Unmarshal(rec.Body.Bytes(), &updated); err != nil {
		t.Fatalf("decode update response: %v", err)
	}
	if updated.Nickname != "alice2" || updated.HighScore != 9223372036854775807 || updated.Ranked || updated.Warhead != 3 {
		t.Fatalf("unexpected updated user: %+v", updated)
	}

	// Warhead must stay within 0-3
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", created.ID), map[string]any{
		"warhead": 4,
	})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("invalid warhead: expected 400, got %d: %s", rec.Code, rec.Body.String())
	}

	// Assign to a crew
	rec = doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": "2026-11-01T10:00:00Z",
		"issuer":   "staff-a",
	})
	var reservation Reservation
	_ = json.Unmarshal(rec.Body.Bytes(), &reservation)

	rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", reservation.ID), nil)
	var attendee1 Attendee
	_ = json.Unmarshal(rec.Body.Bytes(), &attendee1)

	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", attendee1.ID), map[string]any{
		"user_id": created.ID,
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("assign user: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	// Reservation detail should embed the assigned user's nickname/high score
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/reservations/%d", reservation.ID), nil)
	var withUser Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &withUser); err != nil {
		t.Fatalf("decode get response: %v", err)
	}
	if len(withUser.Attendees) != 1 || withUser.Attendees[0].User == nil || withUser.Attendees[0].User.Nickname != "alice2" {
		t.Fatalf("expected embedded user, got %+v", withUser.Attendees)
	}

	// Same user cannot be assigned to a second crew within the same team
	rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", reservation.ID), nil)
	var attendee2 Attendee
	_ = json.Unmarshal(rec.Body.Bytes(), &attendee2)

	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", attendee2.ID), map[string]any{
		"user_id": created.ID,
	})
	if rec.Code != http.StatusConflict {
		t.Fatalf("duplicate assignment: expected 409, got %d: %s", rec.Code, rec.Body.String())
	}

	// Assigning to an unknown user id fails
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", attendee2.ID), map[string]any{
		"user_id": 999999,
	})
	if rec.Code != http.StatusNotFound {
		t.Fatalf("unknown user: expected 404, got %d: %s", rec.Code, rec.Body.String())
	}
}
