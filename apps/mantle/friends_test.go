package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"
)

func TestFriends(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	createUser := func(name string) int64 {
		rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": name})
		var u User
		if err := json.Unmarshal(rec.Body.Bytes(), &u); err != nil {
			t.Fatalf("decode created user: %v", err)
		}
		return u.ID
	}
	alice := createUser("alice")
	bob := createUser("bob")
	carol := createUser("carol")
	dave := createUser("dave")

	// 同じチーム(reserv)に割り当てられると、双方向で自動的に知り合いになる。
	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC),
		"issuer":   "staff",
		"type":     "shooting",
	})
	var reservation Reservation
	_ = json.Unmarshal(rec.Body.Bytes(), &reservation)

	for _, uid := range []int64{alice, bob} {
		rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", reservation.ID), nil)
		var a Member
		_ = json.Unmarshal(rec.Body.Bytes(), &a)
		rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", a.ID), map[string]any{"user_id": uid})
		if rec.Code != http.StatusOK {
			t.Fatalf("assign attendee: expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
	}

	fetchFriends := func(userID int64) []RankingEntry {
		rec := doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/ranking", userID), nil)
		var ranking Ranking
		if err := json.Unmarshal(rec.Body.Bytes(), &ranking); err != nil {
			t.Fatalf("decode ranking: %v", err)
		}
		return ranking.Friends
	}

	hasFriend := func(friends []RankingEntry, id int64) bool {
		for _, f := range friends {
			if f.ID == id {
				return true
			}
		}
		return false
	}

	if !hasFriend(fetchFriends(alice), bob) {
		t.Fatalf("expected alice and bob to be friends after sharing a team")
	}
	if !hasFriend(fetchFriends(bob), alice) {
		t.Fatalf("expected the team friendship to be bidirectional")
	}
	if hasFriend(fetchFriends(alice), carol) {
		t.Fatalf("carol was never on a team with alice, should not be a friend")
	}

	// 同じチームの知り合いにはsame_teamが付く
	for _, f := range fetchFriends(alice) {
		if f.ID == bob && !f.SameTeam {
			t.Fatalf("expected bob to be marked as a teammate of alice, got %+v", f)
		}
	}

	codeOf := func(userID int64) string {
		rec := doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d", userID), nil)
		var u User
		_ = json.Unmarshal(rec.Body.Bytes(), &u)
		return u.FriendCode
	}

	// 知り合いコードでの手動追加は、追加した側から見た一方向のみ。小文字でも通る。
	rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/users/%d/friends", alice), map[string]any{"code": strings.ToLower(codeOf(carol))})
	if rec.Code != http.StatusNoContent {
		t.Fatalf("add friend: expected 204, got %d: %s", rec.Code, rec.Body.String())
	}
	if !hasFriend(fetchFriends(alice), carol) {
		t.Fatalf("expected carol to be added as alice's friend")
	}
	if hasFriend(fetchFriends(carol), alice) {
		t.Fatalf("manual add should not be bidirectional")
	}
	for _, f := range fetchFriends(alice) {
		if f.ID == carol && f.SameTeam {
			t.Fatalf("carol was added by code, should not be marked as a teammate: %+v", f)
		}
	}

	// 存在しないコードは404
	rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/users/%d/friends", alice), map[string]any{"code": "????"})
	if rec.Code != http.StatusNotFound {
		t.Fatalf("add unknown friend: expected 404, got %d: %s", rec.Code, rec.Body.String())
	}

	// 自分のコードは400
	rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/users/%d/friends", dave), map[string]any{"code": codeOf(dave)})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("add self: expected 400, got %d: %s", rec.Code, rec.Body.String())
	}
}
