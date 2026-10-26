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
	if created.Nickname != "alice" || created.HighScore != 0 || !created.Ranked || created.Warhead != 0 || created.Icon != 0 {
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

	// Icon (0-9)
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
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", created.ID), map[string]any{"icon": 10})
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

func TestRanking(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	// 20人登録し、ハイスコア降順の順位を作る。奇数IDは掲載除外(ranked=false)。
	// アイコンは登録順に0〜9を割り当て、ランキングにも載ることを確かめる。
	var ids []int64
	for i := 0; i < 20; i++ {
		rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{
			"nickname":   fmt.Sprintf("user%d", i),
			"high_score": fmt.Sprintf("%d", 1000-i),
			"icon":       i % 10,
		})
		var u User
		_ = json.Unmarshal(rec.Body.Bytes(), &u)
		ids = append(ids, u.ID)
		if i%2 == 1 {
			doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", u.ID), map[string]any{"ranked": false})
		}
	}

	// idsは登録順(=ハイスコア降順)なので、掲載対象(偶数インデックス)は
	// users0,2,4,... の順でランク1,2,3,...になる。
	rankedIDs := make([]int64, 0, 10)
	for i, id := range ids {
		if i%2 == 0 {
			rankedIDs = append(rankedIDs, id)
		}
	}

	// Top: 掲載ユーザーのうち上位15人が、スコア順に返る
	rec := doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/ranking", rankedIDs[0]), nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("ranking: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var ranking Ranking
	if err := json.Unmarshal(rec.Body.Bytes(), &ranking); err != nil {
		t.Fatalf("decode ranking response: %v", err)
	}
	if len(ranking.Top) != 10 {
		t.Fatalf("expected 10 ranked users in top, got %d", len(ranking.Top))
	}
	if ranking.Total != 10 {
		t.Fatalf("expected total of 10 ranked users, got %d", ranking.Total)
	}
	for i, entry := range ranking.Top {
		if entry.ID != rankedIDs[i] || entry.Rank != int64(i+1) || entry.Icon != int16((i*2)%10) {
			t.Fatalf("unexpected top[%d]: %+v", i, entry)
		}
	}

	// Nearby: 自分(rank 6, 0-indexed 5)を中心に、上下7人以内の掲載ユーザーが返る
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/ranking", rankedIDs[5]), nil)
	if err := json.Unmarshal(rec.Body.Bytes(), &ranking); err != nil {
		t.Fatalf("decode ranking response: %v", err)
	}
	if len(ranking.Nearby) != 10 {
		t.Fatalf("expected 10 ranked users in nearby (window covers all ranked users), got %d", len(ranking.Nearby))
	}
	found := false
	for _, entry := range ranking.Nearby {
		if entry.ID == rankedIDs[5] && entry.Rank == 6 {
			found = true
		}
	}
	if !found {
		t.Fatalf("expected requesting user in nearby, got %+v", ranking.Nearby)
	}

	// 掲載オフのユーザーはnearbyが空
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/ranking", ids[1]), nil)
	if err := json.Unmarshal(rec.Body.Bytes(), &ranking); err != nil {
		t.Fatalf("decode ranking response: %v", err)
	}
	if len(ranking.Nearby) != 0 {
		t.Fatalf("expected empty nearby for unranked user, got %+v", ranking.Nearby)
	}
}
