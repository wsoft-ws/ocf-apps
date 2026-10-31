package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"testing"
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
