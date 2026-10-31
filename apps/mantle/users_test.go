package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"
)

func TestUserCRUDAndAssignment(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	// Create
	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{
		"name": "alice",
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("create: expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	var created User
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decode create response: %v", err)
	}
	if created.Name != "alice" || created.HighScore != 0 || !created.Ranked || created.Warhead != 0 || created.Icon != 0 {
		t.Fatalf("unexpected created user: %+v", created)
	}
	if len(created.FriendCode) != 4 {
		t.Fatalf("expected a 4-character friend code, got %q", created.FriendCode)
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

	// Update (name + bigint high score + ranking opt-out + warhead)
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", created.ID), map[string]any{
		"name":       "alice2",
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
	if updated.Name != "alice2" || updated.HighScore != 9223372036854775807 || updated.Ranked || updated.Warhead != 3 {
		t.Fatalf("unexpected updated user: %+v", updated)
	}

	// Icon (0-10)
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", created.ID), map[string]any{"icon": 7})
	if rec.Code != http.StatusOK {
		t.Fatalf("update icon: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &updated); err != nil {
		t.Fatalf("decode update response: %v", err)
	}
	if updated.Icon != 7 || updated.FriendCode != created.FriendCode {
		t.Fatalf("unexpected user after icon update: %+v", updated)
	}
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", created.ID), map[string]any{"icon": 11})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("invalid icon: expected 400, got %d: %s", rec.Code, rec.Body.String())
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
		"type":     "shooting",
	})
	var reservation Reservation
	_ = json.Unmarshal(rec.Body.Bytes(), &reservation)

	rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", reservation.ID), nil)
	var attendee1 Member
	_ = json.Unmarshal(rec.Body.Bytes(), &attendee1)

	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", attendee1.ID), map[string]any{
		"user_id": created.ID,
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("assign user: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	// Reservation detail should embed the assigned user's name/high score/icon
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/reservations/%d", reservation.ID), nil)
	var withUser Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &withUser); err != nil {
		t.Fatalf("decode get response: %v", err)
	}
	if len(withUser.Members) != 1 || withUser.Members[0].User == nil || withUser.Members[0].User.Name != "alice2" || withUser.Members[0].User.Icon != 7 {
		t.Fatalf("expected embedded user, got %+v", withUser.Members)
	}

	// Same user cannot be assigned to a second crew within the same team
	rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", reservation.ID), nil)
	var attendee2 Member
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

func TestUserReservation(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": "crew"})
	var u User
	_ = json.Unmarshal(rec.Body.Bytes(), &u)

	// まだどのチームにも入っていなければ404
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/reservation", u.ID), nil)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("no team: expected 404, got %d: %s", rec.Code, rec.Body.String())
	}

	join := func(visitAt time.Time) int64 {
		rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{"visit_at": visitAt, "issuer": "staff", "type": "shooting"})
		var res Reservation
		_ = json.Unmarshal(rec.Body.Bytes(), &res)
		rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", res.ID), nil)
		var a Member
		_ = json.Unmarshal(rec.Body.Bytes(), &a)
		doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", a.ID), map[string]any{"user_id": u.ID})
		return res.ID
	}

	past := join(time.Now().Add(-48 * time.Hour))
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/reservation", u.ID), nil)
	var got Reservation
	_ = json.Unmarshal(rec.Body.Bytes(), &got)
	if rec.Code != http.StatusOK || got.ID != past || len(got.Members) != 1 {
		t.Fatalf("expected the only (past) team with its members, got %d %+v", rec.Code, got)
	}

	// これから来るチームがあれば、そちらを優先する。遠い未来より近い未来が先
	later := join(time.Now().Add(72 * time.Hour))
	soon := join(time.Now().Add(30 * time.Minute))
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/reservation", u.ID), nil)
	_ = json.Unmarshal(rec.Body.Bytes(), &got)
	if got.ID != soon {
		t.Fatalf("expected the upcoming team %d (not %d or %d), got %d", soon, later, past, got.ID)
	}

	// キャンセルされたチームは、時刻が一番早くても選ばない(クルーの割り当ては残ったまま)
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", soon), map[string]any{"status": "canceled"})
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/reservation", u.ID), nil)
	_ = json.Unmarshal(rec.Body.Bytes(), &got)
	if got.ID != later {
		t.Fatalf("expected the replacement team %d after %d was canceled, got %d", later, soon, got.ID)
	}

	// 全部キャンセルなら、どのチームにも入っていないのと同じ404
	for _, id := range []int64{past, later} {
		doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", id), map[string]any{"status": "canceled"})
	}
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/reservation", u.ID), nil)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("all teams canceled: expected 404, got %d: %s", rec.Code, rec.Body.String())
	}
}

// ユーザーがmistery/shooting両方の予約に同時に入っている場合、typeクエリパラメータで
// 絞り込まないと呼び出し元が期待しないアトラクションの予約が返ってしまう。
func TestUserReservationScopedByType(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": "crew"})
	var u User
	_ = json.Unmarshal(rec.Body.Bytes(), &u)

	join := func(visitAt time.Time, reservType string) int64 {
		rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{"visit_at": visitAt, "issuer": "staff", "type": reservType})
		var res Reservation
		_ = json.Unmarshal(rec.Body.Bytes(), &res)
		rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", res.ID), nil)
		var a Member
		_ = json.Unmarshal(rec.Body.Bytes(), &a)
		doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", a.ID), map[string]any{"user_id": u.ID})
		return res.ID
	}

	// shootingの方が来場が早いので、type指定なしだとshootingが優先して返る
	shooting := join(time.Now().Add(30*time.Minute), "shooting")
	mistery := join(time.Now().Add(1*time.Hour), "mistery")

	var got Reservation
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/reservation?type=shooting", u.ID), nil)
	_ = json.Unmarshal(rec.Body.Bytes(), &got)
	if rec.Code != http.StatusOK || got.ID != shooting {
		t.Fatalf("expected the shooting team %d, got %d %+v", shooting, rec.Code, got)
	}

	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/reservation?type=mistery", u.ID), nil)
	_ = json.Unmarshal(rec.Body.Bytes(), &got)
	if rec.Code != http.StatusOK || got.ID != mistery {
		t.Fatalf("expected the mistery team %d, got %d %+v", mistery, rec.Code, got)
	}

	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/reservation?type=bogus", u.ID), nil)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("invalid type: expected 400, got %d: %s", rec.Code, rec.Body.String())
	}
}

func TestFriendCodeLookup(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": "top", "icon": 3})
	var top User
	_ = json.Unmarshal(rec.Body.Bytes(), &top)
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", top.ID), map[string]any{"high_score": "500"})

	rec = doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": "hidden", "ranked": false})
	var hidden User
	_ = json.Unmarshal(rec.Body.Bytes(), &hidden)
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", hidden.ID), map[string]any{"high_score": "900"})

	var owner FriendCodeOwner
	rec = doJSON(t, mux, http.MethodGet, "/api/friend-codes/"+strings.ToLower(top.FriendCode), nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("lookup: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &owner)
	if owner.ID != top.ID || owner.Icon != 3 || owner.Rank == nil || *owner.Rank != 1 {
		t.Fatalf("unexpected owner: %+v", owner)
	}

	// 未掲載のユーザーはrankがnull
	rec = doJSON(t, mux, http.MethodGet, "/api/friend-codes/"+hidden.FriendCode, nil)
	owner = FriendCodeOwner{}
	_ = json.Unmarshal(rec.Body.Bytes(), &owner)
	if owner.ID != hidden.ID || owner.Rank != nil {
		t.Fatalf("expected an unranked owner without rank, got %+v", owner)
	}

	rec = doJSON(t, mux, http.MethodGet, "/api/friend-codes/????", nil)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("unknown code: expected 404, got %d: %s", rec.Code, rec.Body.String())
	}
}
