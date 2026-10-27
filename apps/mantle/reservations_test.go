package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"
)

func testServer(t *testing.T) *server {
	t.Helper()

	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		databaseURL = os.Getenv("DATABASE_URL")
	}
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL or DATABASE_URL must be set to run this test")
	}

	ctx := context.Background()
	db, err := connectDB(ctx, databaseURL)
	if err != nil {
		t.Fatalf("connect to database: %v", err)
	}
	t.Cleanup(db.Close)

	if _, err := db.Exec(ctx, `TRUNCATE reservations, attendees, users RESTART IDENTITY CASCADE`); err != nil {
		t.Fatalf("reset schema: %v", err)
	}

	return &server{db: db}
}

func doJSON(t *testing.T, mux http.Handler, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()

	var reqBody *bytes.Buffer
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal request body: %v", err)
		}
		reqBody = bytes.NewBuffer(b)
	} else {
		reqBody = bytes.NewBuffer(nil)
	}

	req := httptest.NewRequest(method, path, reqBody)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestReservationCRUD(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	visitAt := time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC)

	// Create
	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": visitAt,
		"issuer":   "staff-a",
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("create: expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	var created Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decode create response: %v", err)
	}
	if created.Issuer != "staff-a" || !created.VisitAt.Equal(visitAt) {
		t.Fatalf("unexpected created reservation: %+v", created)
	}

	// Get
	rec = doJSON(t, mux, http.MethodGet, "/api/reservations/1", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("get: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	// List
	rec = doJSON(t, mux, http.MethodGet, "/api/reservations", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("list: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var list []Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list response: %v", err)
	}
	if len(list) != 1 {
		t.Fatalf("expected 1 reservation, got %d", len(list))
	}

	// Update
	rec = doJSON(t, mux, http.MethodPatch, "/api/reservations/1", map[string]any{
		"issuer": "staff-b",
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("update: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var updated Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &updated); err != nil {
		t.Fatalf("decode update response: %v", err)
	}
	if updated.Issuer != "staff-b" || !updated.VisitAt.Equal(visitAt) {
		t.Fatalf("unexpected updated reservation: %+v", updated)
	}
	if updated.State != "ready" {
		t.Fatalf("expected default state ready, got %q", updated.State)
	}

	// Update state
	rec = doJSON(t, mux, http.MethodPatch, "/api/reservations/1", map[string]any{
		"state": "playing",
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("update state: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &updated); err != nil {
		t.Fatalf("decode update state response: %v", err)
	}
	if updated.State != "playing" {
		t.Fatalf("expected state playing, got %q", updated.State)
	}

	// Update state with invalid value
	rec = doJSON(t, mux, http.MethodPatch, "/api/reservations/1", map[string]any{
		"state": "bogus",
	})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("update invalid state: expected 400, got %d: %s", rec.Code, rec.Body.String())
	}

	// Add attendee
	rec = doJSON(t, mux, http.MethodPost, "/api/reservations/1/attendees", nil)
	if rec.Code != http.StatusCreated {
		t.Fatalf("add attendee: expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	var attendee Attendee
	if err := json.Unmarshal(rec.Body.Bytes(), &attendee); err != nil {
		t.Fatalf("decode attendee response: %v", err)
	}
	if attendee.ReservationID != 1 {
		t.Fatalf("unexpected attendee: %+v", attendee)
	}

	// Get again, expect attendee embedded
	rec = doJSON(t, mux, http.MethodGet, "/api/reservations/1", nil)
	var withAttendee Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &withAttendee); err != nil {
		t.Fatalf("decode get response: %v", err)
	}
	if len(withAttendee.Attendees) != 1 {
		t.Fatalf("expected 1 attendee, got %d", len(withAttendee.Attendees))
	}

	// Assign pod
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", attendee.ID), map[string]any{
		"pod_id": 5,
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("assign pod: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var withPod Attendee
	if err := json.Unmarshal(rec.Body.Bytes(), &withPod); err != nil {
		t.Fatalf("decode assign pod response: %v", err)
	}
	if withPod.PodID == nil || *withPod.PodID != 5 {
		t.Fatalf("unexpected attendee after pod assignment: %+v", withPod)
	}

	// Record game result
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", attendee.ID), map[string]any{
		"score":       12500,
		"shots_fired": 120,
		"shots_hit":   97,
		"hits":        map[string]int64{"debris": 85, "asteroid": 12},
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("record result: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var withResult Attendee
	if err := json.Unmarshal(rec.Body.Bytes(), &withResult); err != nil {
		t.Fatalf("decode record result response: %v", err)
	}
	if withResult.Score != 12500 || withResult.ShotsFired != 120 || withResult.ShotsHit != 97 || withResult.Hits["debris"] != 85 || withResult.Hits["asteroid"] != 12 {
		t.Fatalf("unexpected attendee after recording result: %+v", withResult)
	}
	// pod_id set earlier must survive an update that doesn't touch it
	if withResult.PodID == nil || *withResult.PodID != 5 {
		t.Fatalf("expected pod_id to be preserved, got %+v", withResult)
	}

	// Delete attendee
	rec = doJSON(t, mux, http.MethodDelete, fmt.Sprintf("/api/attendees/%d", attendee.ID), nil)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("delete attendee: expected 204, got %d: %s", rec.Code, rec.Body.String())
	}

	// Delete reservation
	rec = doJSON(t, mux, http.MethodDelete, "/api/reservations/1", nil)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("delete reservation: expected 204, got %d: %s", rec.Code, rec.Body.String())
	}

	// Get after delete, expect 404
	rec = doJSON(t, mux, http.MethodGet, "/api/reservations/1", nil)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("get after delete: expected 404, got %d: %s", rec.Code, rec.Body.String())
	}
}
