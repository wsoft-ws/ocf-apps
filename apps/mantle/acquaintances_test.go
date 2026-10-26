package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strings"
	"testing"
	"time"
)

func TestAcquaintances(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	createUser := func(nickname string) int64 {
		rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"nickname": nickname})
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

	// 同じチーム(reservation)に割り当てられると、双方向で自動的に知り合いになる。
	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC),
		"issuer":   "staff",
	})
	var reservation Reservation
	_ = json.Unmarshal(rec.Body.Bytes(), &reservation)

	for _, uid := range []int64{alice, bob} {
		rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", reservation.ID), nil)
		var a Attendee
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
		t.Fatalf("expected alice and bob to be acquaintances after sharing a team")
	}
	if !hasFriend(fetchFriends(bob), alice) {
		t.Fatalf("expected the team acquaintance to be bidirectional")
	}
	if hasFriend(fetchFriends(alice), carol) {
		t.Fatalf("carol was never on a team with alice, should not be an acquaintance")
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
	rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/users/%d/acquaintances", alice), map[string]any{"code": strings.ToLower(codeOf(carol))})
	if rec.Code != http.StatusNoContent {
		t.Fatalf("add acquaintance: expected 204, got %d: %s", rec.Code, rec.Body.String())
	}
	if !hasFriend(fetchFriends(alice), carol) {
		t.Fatalf("expected carol to be added as alice's acquaintance")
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
	rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/users/%d/acquaintances", alice), map[string]any{"code": "????"})
	if rec.Code != http.StatusNotFound {
		t.Fatalf("add unknown acquaintance: expected 404, got %d: %s", rec.Code, rec.Body.String())
	}

	// 自分のコードは400
	rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/users/%d/acquaintances", dave), map[string]any{"code": codeOf(dave)})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("add self: expected 400, got %d: %s", rec.Code, rec.Body.String())
	}
}

// 既存データ(acquaintancesテーブル導入前にチームを組んでいたユーザー)は、
// schema.sqlの再適用(=mantle再起動)でバックフィルされる。
func TestAcquaintanceBackfillFromExistingTeams(t *testing.T) {
	s := testServer(t)
	mux := s.routes()
	ctx := context.Background()

	createUser := func(nickname string) int64 {
		rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"nickname": nickname})
		var u User
		_ = json.Unmarshal(rec.Body.Bytes(), &u)
		return u.ID
	}
	alice := createUser("alice-backfill")
	bob := createUser("bob-backfill")

	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC),
		"issuer":   "staff",
	})
	var reservation Reservation
	_ = json.Unmarshal(rec.Body.Bytes(), &reservation)

	// attendeesのuser_idを直接書き換え、acquaintancesテーブル導入前の
	// 「APIを経由せず既に組まれていたチーム」を再現する。
	for _, uid := range []int64{alice, bob} {
		rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", reservation.ID), nil)
		var a Attendee
		_ = json.Unmarshal(rec.Body.Bytes(), &a)
		if _, err := s.db.Exec(ctx, `UPDATE attendees SET user_id = $1 WHERE id = $2`, uid, a.ID); err != nil {
			t.Fatalf("directly assign attendee: %v", err)
		}
	}

	var before int
	if err := s.db.QueryRow(ctx, `SELECT count(*) FROM acquaintances WHERE user_id = $1 AND acquaintance_id = $2`, alice, bob).Scan(&before); err != nil {
		t.Fatalf("count acquaintances before backfill: %v", err)
	}
	if before != 0 {
		t.Fatalf("expected no acquaintance row before backfill, got %d", before)
	}

	// mantle再起動を模してschema.sqlを再適用する。
	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		databaseURL = os.Getenv("DATABASE_URL")
	}
	db2, err := connectDB(ctx, databaseURL)
	if err != nil {
		t.Fatalf("reconnect (re-apply schema): %v", err)
	}
	defer db2.Close()

	var after int
	if err := db2.QueryRow(ctx, `SELECT count(*) FROM acquaintances WHERE user_id = $1 AND acquaintance_id = $2`, alice, bob).Scan(&after); err != nil {
		t.Fatalf("count acquaintances after backfill: %v", err)
	}
	if after != 1 {
		t.Fatalf("expected backfill to create the acquaintance row, got count %d", after)
	}
}

// 知り合いコード導入前に登録していたユーザーにも、schema.sqlの再適用で重複しない
// コードが払い出される。
func TestFriendCodeBackfill(t *testing.T) {
	s := testServer(t)
	ctx := context.Background()

	if _, err := s.db.Exec(ctx, `ALTER TABLE users ALTER COLUMN friend_code DROP NOT NULL`); err != nil {
		t.Fatalf("relax friend_code: %v", err)
	}
	for _, name := range []string{"old-1", "old-2", "old-3"} {
		if _, err := s.db.Exec(ctx, `INSERT INTO users (nickname, friend_code) VALUES ($1, NULL)`, name); err != nil {
			t.Fatalf("insert legacy user: %v", err)
		}
	}

	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		databaseURL = os.Getenv("DATABASE_URL")
	}
	db2, err := connectDB(ctx, databaseURL)
	if err != nil {
		t.Fatalf("reconnect (re-apply schema): %v", err)
	}
	defer db2.Close()

	var missing, distinct, total int
	if err := db2.QueryRow(ctx,
		`SELECT count(*) FILTER (WHERE friend_code IS NULL), count(DISTINCT friend_code), count(*) FROM users`).
		Scan(&missing, &distinct, &total); err != nil {
		t.Fatalf("count friend codes: %v", err)
	}
	if missing != 0 || distinct != total {
		t.Fatalf("expected every user to have a unique friend code, got missing=%d distinct=%d total=%d", missing, distinct, total)
	}
}
