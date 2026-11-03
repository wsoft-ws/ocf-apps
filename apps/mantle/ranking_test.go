package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"testing"
	"time"
)

func TestRanking(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	// 20人登録し、ハイスコア降順の順位を作る。奇数IDは掲載除外(ranked=false)。
	// アイコンは登録順に0〜9を割り当て、ランキングにも載ることを確かめる。
	var ids []int64
	for i := 0; i < 20; i++ {
		rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{
			"name": fmt.Sprintf("user%d", i),
			"icon": i % 10,
		})
		var u User
		_ = json.Unmarshal(rec.Body.Bytes(), &u)
		doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", u.ID), map[string]any{
			"high_score": fmt.Sprintf("%d", 1000-i),
		})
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

// 運営向けの全体ランキング(ユーザーを指定しない)を確認する。
func TestOverallRanking(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	// 5人登録し、ハイスコア降順の順位を作る。3人目(index2)は掲載除外。
	var ids []int64
	for i := 0; i < 5; i++ {
		rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": fmt.Sprintf("user%d", i)})
		var u User
		_ = json.Unmarshal(rec.Body.Bytes(), &u)
		doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", u.ID), map[string]any{
			"high_score": fmt.Sprintf("%d", 1000-i),
		})
		ids = append(ids, u.ID)
	}
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", ids[2]), map[string]any{"ranked": false})

	rec := doJSON(t, mux, http.MethodGet, "/api/ranking", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("overall ranking: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var ranking OverallRanking
	if err := json.Unmarshal(rec.Body.Bytes(), &ranking); err != nil {
		t.Fatalf("decode overall ranking: %v", err)
	}
	// 掲載4人がスコア降順・連番のランクで返る(除外したindex2は飛ばす)
	wantIDs := []int64{ids[0], ids[1], ids[3], ids[4]}
	if len(ranking.Overall) != 4 || ranking.Total != 4 {
		t.Fatalf("expected 4 ranked users, got overall=%d total=%d", len(ranking.Overall), ranking.Total)
	}
	for i, entry := range ranking.Overall {
		if entry.ID != wantIDs[i] || entry.Rank != int64(i+1) {
			t.Fatalf("unexpected overall[%d]: %+v", i, entry)
		}
	}

	// limitで件数を絞れる
	rec = doJSON(t, mux, http.MethodGet, "/api/ranking?limit=2", nil)
	_ = json.Unmarshal(rec.Body.Bytes(), &ranking)
	if len(ranking.Overall) != 2 || ranking.Overall[0].ID != ids[0] {
		t.Fatalf("expected top 2 with limit, got %+v", ranking.Overall)
	}
	// 全体の掲載人数(total)はlimitに左右されない
	if ranking.Total != 4 {
		t.Fatalf("expected total to stay 4 regardless of limit, got %d", ranking.Total)
	}

	// 不正なlimitは400
	rec = doJSON(t, mux, http.MethodGet, "/api/ranking?limit=0", nil)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("limit=0: expected 400, got %d", rec.Code)
	}
}

func TestDailyRanking(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": "player"})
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

// shootingGame は3人分のクルー枠を持つshooting予約を作り、各クルーにPodとscoreを
// 入れる(userIDsの0はユーザー未紐付け=ゲスト)。予約はdoneにしない。
// visitAfterは来場予定を今から何時間後にするか(同じ枠の定員に当たらないよう予約ごとに変える)。
func shootingGame(t *testing.T, mux http.Handler, visitAfter int, userIDs []int64, scores []int64, results []map[string]int64) (Reservation, []Member) {
	t.Helper()
	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Now().Add(time.Duration(visitAfter) * time.Hour), "issuer": "staff", "type": "shooting",
	})
	var reservation Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &reservation); err != nil {
		t.Fatalf("decode reservation: %v", err)
	}
	var seats []Member
	for i := range scores {
		rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", reservation.ID), nil)
		var seat Member
		if err := json.Unmarshal(rec.Body.Bytes(), &seat); err != nil {
			t.Fatalf("decode attendee: %v", err)
		}
		if userIDs[i] != 0 {
			doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", seat.ID), map[string]any{"user_id": userIDs[i]})
		}
		result := map[string]int64{}
		if results != nil {
			result = results[i]
		}
		rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", seat.ID), map[string]any{
			"pod_id": i + 1, "score": scores[i], "result": result,
		})
		if rec.Code != http.StatusOK {
			t.Fatalf("set result: expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
		seats = append(seats, seat)
	}
	return reservation, seats
}

func markDone(t *testing.T, mux http.Handler, reservID int64) {
	t.Helper()
	rec := doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", reservID), map[string]any{"status": "done"})
	if rec.Code != http.StatusOK {
		t.Fatalf("mark done: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
}

func getOverallRanking(t *testing.T, mux http.Handler) OverallRanking {
	t.Helper()
	rec := doJSON(t, mux, http.MethodGet, "/api/ranking", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("overall ranking: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var ranking OverallRanking
	if err := json.Unmarshal(rec.Body.Bytes(), &ranking); err != nil {
		t.Fatalf("decode overall ranking: %v", err)
	}
	return ranking
}

// 運営向けランキングには、ユーザーを紐付けずに遊んだクルーもゲストとして載る。
// 終了前(done前)のプレイ・Podの無いクルー・0点のクルーは載らない。
func TestOverallRankingIncludesGuests(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": "alice"})
	var alice User
	_ = json.Unmarshal(rec.Body.Bytes(), &alice)

	// alice(5000)・ゲスト(8000)・ゲスト(0点)の3人で遊んで終了
	reservation, seats := shootingGame(t, mux, 1, []int64{alice.ID, 0, 0}, []int64{5000, 8000, 0}, nil)
	markDone(t, mux, reservation.ID)

	// まだ終わっていない予約のゲストは載らない
	shootingGame(t, mux, 2, []int64{0}, []int64{9999}, nil)

	// Podを割り当てられなかった(プレイしていない)ゲスト枠は、終了済みでも載らない
	rec = doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Now().Add(3 * time.Hour), "issuer": "staff", "type": "shooting",
	})
	var noPod Reservation
	_ = json.Unmarshal(rec.Body.Bytes(), &noPod)
	rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", noPod.ID), nil)
	var noPodSeat Member
	_ = json.Unmarshal(rec.Body.Bytes(), &noPodSeat)
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", noPodSeat.ID), map[string]any{"score": 7777})
	markDone(t, mux, noPod.ID)

	ranking := getOverallRanking(t, mux)
	for name, entries := range map[string][]RankingEntry{"overall": ranking.Overall, "daily": ranking.Daily} {
		if len(entries) != 2 {
			t.Fatalf("%s: expected guest and alice, got %+v", name, entries)
		}
		guest, user := entries[0], entries[1]
		if !guest.Guest || guest.ID != seats[1].ID || guest.Name != guestName || guest.HighScore != 8000 || guest.Rank != 1 {
			t.Fatalf("%s: unexpected guest entry: %+v", name, guest)
		}
		if user.Guest || user.ID != alice.ID || user.HighScore != 5000 || user.Rank != 2 {
			t.Fatalf("%s: unexpected user entry: %+v", name, user)
		}
	}
	if ranking.Total != 1 || ranking.Guests != 1 {
		t.Fatalf("expected total=1 guests=1, got total=%d guests=%d", ranking.Total, ranking.Guests)
	}

	// geofront向けのランキングにはゲストは混ざらない
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/ranking", alice.ID), nil)
	var userRanking Ranking
	_ = json.Unmarshal(rec.Body.Bytes(), &userRanking)
	if len(userRanking.Top) != 1 || userRanking.Top[0].ID != alice.ID || len(userRanking.Daily) != 1 {
		t.Fatalf("expected only alice in user ranking, got %+v", userRanking)
	}
}

// done後に求人票のQRを読んでクルーにユーザーを紐付けても、そのプレイのスコア・
// ミッション・デブリがユーザーに反映され、ゲストのエントリはユーザーに置き換わる。
func TestLateLinkedAttendeeGetsResult(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	reservation, seats := shootingGame(t, mux, 1, []int64{0}, []int64{12_000},
		[]map[string]int64{{"shotsFired": 10, "shotsHit": 10, "antenna": 1}})
	markDone(t, mux, reservation.ID)

	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": "late"})
	var late User
	_ = json.Unmarshal(rec.Body.Bytes(), &late)
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", seats[0].ID), map[string]any{"user_id": late.ID})
	if rec.Code != http.StatusOK {
		t.Fatalf("link: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	// 同じユーザーの再送でも結果は変わらない
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", seats[0].ID), map[string]any{"user_id": late.ID})

	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d", late.ID), nil)
	var after User
	_ = json.Unmarshal(rec.Body.Bytes(), &after)
	if after.HighScore != 12_000 {
		t.Fatalf("expected high_score 12000 after late link, got %d", after.HighScore)
	}
	// ルーキー(10000点以上)・スナイパー(命中率100%)・アステロイド(衝突0)
	if want := []int64{missionRookie, missionSniper, missionAsteroid}; !slices.Equal(after.AchievementIDs, want) {
		t.Fatalf("expected achievements %v, got %v", want, after.AchievementIDs)
	}
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/collection", late.ID), nil)
	var collection Collection
	_ = json.Unmarshal(rec.Body.Bytes(), &collection)
	if len(collection.Found) != 1 || collection.Found[0].Debris != "antenna" {
		t.Fatalf("expected antenna collected after late link, got %+v", collection.Found)
	}

	ranking := getOverallRanking(t, mux)
	if len(ranking.Overall) != 1 || ranking.Overall[0].Guest || ranking.Overall[0].ID != late.ID || ranking.Overall[0].HighScore != 12_000 {
		t.Fatalf("expected late user instead of guest in overall, got %+v", ranking.Overall)
	}
	if len(ranking.Daily) != 1 || ranking.Daily[0].ID != late.ID || ranking.Daily[0].HighScore != 12_000 {
		t.Fatalf("expected late user in daily, got %+v", ranking.Daily)
	}
}
