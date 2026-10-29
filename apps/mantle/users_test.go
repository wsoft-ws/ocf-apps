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
	// アイコンは登録順に0〜8(解放条件のないもの)を割り当て、ランキングにも載ることを確かめる。
	var ids []int64
	for i := 0; i < 20; i++ {
		rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{
			"nickname":   fmt.Sprintf("user%d", i),
			"high_score": fmt.Sprintf("%d", 1000-i),
			"icon":       i % crownIcon,
		})
		if rec.Code != http.StatusCreated {
			t.Fatalf("create user%d: expected 201, got %d: %s", i, rec.Code, rec.Body.String())
		}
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
		if entry.ID != rankedIDs[i] || entry.Rank != int64(i+1) || entry.Icon != int16((i*2)%crownIcon) {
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

func TestDailyRanking(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"nickname": "player"})
	var u User
	_ = json.Unmarshal(rec.Body.Bytes(), &u)

	// 初回のスコア更新がそのまま今日のベストになる
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", u.ID), map[string]any{"high_score": "100"})
	// 低いスコアでは更新されない(GREATEST)
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", u.ID), map[string]any{"high_score": "50"})
	// 高いスコアなら更新される
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", u.ID), map[string]any{"high_score": "200"})

	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/ranking", u.ID), nil)
	var ranking Ranking
	if err := json.Unmarshal(rec.Body.Bytes(), &ranking); err != nil {
		t.Fatalf("decode ranking response: %v", err)
	}
	if len(ranking.Daily) != 1 || ranking.Daily[0].ID != u.ID || ranking.Daily[0].HighScore != 200 {
		t.Fatalf("expected today's best score of 200, got %+v", ranking.Daily)
	}

	// 全体のhigh_scoreは置き換えなので、今日のベスト(daily)より低い値に戻っても
	// dailyは変わらない(直前のプレイのほうが良かった記録として残る)
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", u.ID), map[string]any{"high_score": "10"})
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/ranking", u.ID), nil)
	_ = json.Unmarshal(rec.Body.Bytes(), &ranking)
	if len(ranking.Daily) != 1 || ranking.Daily[0].HighScore != 200 {
		t.Fatalf("expected daily best to stay at 200, got %+v", ranking.Daily)
	}

	// ranked=falseのユーザーはdailyにも載らない
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", u.ID), map[string]any{"ranked": false})
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/ranking", u.ID), nil)
	_ = json.Unmarshal(rec.Body.Bytes(), &ranking)
	if len(ranking.Daily) != 0 {
		t.Fatalf("expected unranked user excluded from daily, got %+v", ranking.Daily)
	}
}

func TestUserReservation(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"nickname": "crew"})
	var u User
	_ = json.Unmarshal(rec.Body.Bytes(), &u)

	// まだどのチームにも入っていなければ404
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/reservation", u.ID), nil)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("no team: expected 404, got %d: %s", rec.Code, rec.Body.String())
	}

	join := func(visitAt time.Time) int64 {
		rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{"visit_at": visitAt, "issuer": "staff"})
		var res Reservation
		_ = json.Unmarshal(rec.Body.Bytes(), &res)
		rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", res.ID), nil)
		var a Attendee
		_ = json.Unmarshal(rec.Body.Bytes(), &a)
		doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", a.ID), map[string]any{"user_id": u.ID})
		return res.ID
	}

	past := join(time.Now().Add(-48 * time.Hour))
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/reservation", u.ID), nil)
	var got Reservation
	_ = json.Unmarshal(rec.Body.Bytes(), &got)
	if rec.Code != http.StatusOK || got.ID != past || len(got.Attendees) != 1 {
		t.Fatalf("expected the only (past) team with its attendees, got %d %+v", rec.Code, got)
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
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", soon), map[string]any{"state": "cancelled"})
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/reservation", u.ID), nil)
	_ = json.Unmarshal(rec.Body.Bytes(), &got)
	if got.ID != later {
		t.Fatalf("expected the replacement team %d after %d was cancelled, got %d", later, soon, got.ID)
	}

	// 全部キャンセルなら、どのチームにも入っていないのと同じ404
	for _, id := range []int64{past, later} {
		doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", id), map[string]any{"state": "cancelled"})
	}
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/reservation", u.ID), nil)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("all teams cancelled: expected 404, got %d: %s", rec.Code, rec.Body.String())
	}
}

func TestFriendCodeLookup(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"nickname": "top", "high_score": "500", "icon": 3})
	var top User
	_ = json.Unmarshal(rec.Body.Bytes(), &top)
	rec = doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"nickname": "hidden", "high_score": "900", "ranked": false})
	var hidden User
	_ = json.Unmarshal(rec.Body.Bytes(), &hidden)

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
