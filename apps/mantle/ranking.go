package main

import (
	"context"
	"net/http"
	"strconv"
)

type RankingEntry struct {
	Rank      int64  `json:"rank"`
	ID        int64  `json:"id"`
	Name      string `json:"name"`
	HighScore int64  `json:"high_score,string"`
	Icon      int16  `json:"icon"`
	// SameTeam はfriendsでのみ使う。自分と同じチーム(予約)のクルーならtrue
	SameTeam bool `json:"same_team,omitempty"`
}

type Ranking struct {
	Top     []RankingEntry `json:"top"`
	Nearby  []RankingEntry `json:"nearby"`
	Friends []RankingEntry `json:"friends"`
	// Daily は今日(JST)のベストスコアだけで集計した上位15人
	Daily []RankingEntry `json:"daily"`
	// Total はランキングに掲載されている人数
	Total int64 `json:"total"`
}

const rankingSize = 15

// rankedUsers はranked=trueのユーザーにハイスコア降順の順位を付けるCTE。
const rankedUsers = `ranked AS (
   SELECT u.id, u.name, s.high_score, u.icon,
          ROW_NUMBER() OVER (ORDER BY s.high_score DESC, u.id ASC) AS rank
   FROM users u JOIN user_shooting s ON s.user_id = u.id
   WHERE s.ranked = true
 )`

// getRanking はranked=trueのユーザーをハイスコア降順で並べ、上位15人(top)と
// 指定ユーザーを中心とした周囲15人(nearby、上下7人+自分)、自分と知り合い全員
// (friends、人数の上限なし)、掲載人数(total)を返す。指定ユーザーが未掲載/未登録の
// 場合、nearbyは空になり、friendsには掲載中の知り合いだけが入る。
func (s *server) getRanking(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	top, err := s.queryRanking(r.Context(),
		`WITH `+rankedUsers+`
		 SELECT id, name, high_score, icon, rank, false FROM ranked
		 WHERE rank <= $1
		 ORDER BY rank`, rankingSize)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	half := int64(rankingSize / 2)
	nearby, err := s.queryRanking(r.Context(),
		`WITH `+rankedUsers+`, me AS (SELECT rank FROM ranked WHERE id = $1)
		 SELECT ranked.id, ranked.name, ranked.high_score, ranked.icon, ranked.rank, false
		 FROM ranked, me
		 WHERE ranked.rank BETWEEN me.rank - $2 AND me.rank + $2
		 ORDER BY ranked.rank`, id, half)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	friends, err := s.queryRanking(r.Context(),
		`WITH `+rankedUsers+`
		 SELECT ranked.id, ranked.name, ranked.high_score, ranked.icon, ranked.rank,
		        ranked.id != $1 AND EXISTS (
		          SELECT 1 FROM reserv_member mine
		          JOIN reserv_member theirs ON theirs.reserv_id = mine.reserv_id
		          WHERE mine.user_id = $1 AND theirs.user_id = ranked.id
		        )
		 FROM ranked
		 WHERE id = $1 OR id IN (SELECT friend_id FROM user_friends WHERE user_id = $1)
		 ORDER BY rank`, id)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	daily, err := s.queryRanking(r.Context(),
		`WITH daily_ranked AS (
		   SELECT u.id, u.name, s.daily_high_score AS high_score, u.icon,
		          ROW_NUMBER() OVER (ORDER BY s.daily_high_score DESC, u.id ASC) AS rank
		   FROM users u JOIN user_shooting s ON s.user_id = u.id
		   WHERE s.ranked = true AND s.daily_high_score > 0
		         AND s.daily_score_date = (now() AT TIME ZONE 'Asia/Tokyo')::date
		 )
		 SELECT id, name, high_score, icon, rank, false FROM daily_ranked
		 WHERE rank <= $1
		 ORDER BY rank`, rankingSize)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	var total int64
	if err := s.db.QueryRow(r.Context(), `SELECT count(*) FROM user_shooting WHERE ranked = true`).Scan(&total); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	writeJSON(w, http.StatusOK, Ranking{Top: top, Nearby: nearby, Friends: friends, Daily: daily, Total: total})
}

// OverallRanking は運営(mcc)向けのスコアリザルト。特定ユーザーを起点にしない、
// ランキング全体(ハイスコア上位limit人)と、今日(JST)のベストスコア上位、掲載人数。
type OverallRanking struct {
	// Overall はranked=trueのユーザーをハイスコア降順に並べた上位limit人
	Overall []RankingEntry `json:"overall"`
	// Daily は今日(JST)のベストスコアだけで集計した上位limit人
	Daily []RankingEntry `json:"daily"`
	// Total はランキングに掲載されている人数
	Total int64 `json:"total"`
}

const (
	defaultOverallRankingLimit = 100
	maxOverallRankingLimit     = 500
)

// getOverallRanking はユーザーを指定せずランキング全体を返す。表示件数は
// クエリパラメータlimit(省略時100、上限500)で変えられる。
func (s *server) getOverallRanking(w http.ResponseWriter, r *http.Request) {
	limit := int64(defaultOverallRankingLimit)
	if raw := r.URL.Query().Get("limit"); raw != "" {
		n, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || n < 1 {
			writeError(w, r, http.StatusBadRequest, "limit must be a positive integer")
			return
		}
		if n > maxOverallRankingLimit {
			n = maxOverallRankingLimit
		}
		limit = n
	}

	overall, err := s.queryRanking(r.Context(),
		`WITH `+rankedUsers+`
		 SELECT id, name, high_score, icon, rank, false FROM ranked
		 WHERE rank <= $1
		 ORDER BY rank`, limit)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	daily, err := s.queryRanking(r.Context(),
		`WITH daily_ranked AS (
		   SELECT u.id, u.name, s.daily_high_score AS high_score, u.icon,
		          ROW_NUMBER() OVER (ORDER BY s.daily_high_score DESC, u.id ASC) AS rank
		   FROM users u JOIN user_shooting s ON s.user_id = u.id
		   WHERE s.ranked = true AND s.daily_high_score > 0
		         AND s.daily_score_date = (now() AT TIME ZONE 'Asia/Tokyo')::date
		 )
		 SELECT id, name, high_score, icon, rank, false FROM daily_ranked
		 WHERE rank <= $1
		 ORDER BY rank`, limit)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	var total int64
	if err := s.db.QueryRow(r.Context(), `SELECT count(*) FROM user_shooting WHERE ranked = true`).Scan(&total); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	writeJSON(w, http.StatusOK, OverallRanking{Overall: overall, Daily: daily, Total: total})
}

func (s *server) queryRanking(ctx context.Context, sql string, args ...any) ([]RankingEntry, error) {
	rows, err := s.db.Query(ctx, sql, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	entries := []RankingEntry{}
	for rows.Next() {
		var e RankingEntry
		if err := rows.Scan(&e.ID, &e.Name, &e.HighScore, &e.Icon, &e.Rank, &e.SameTeam); err != nil {
			return nil, err
		}
		entries = append(entries, e)
	}
	return entries, rows.Err()
}
