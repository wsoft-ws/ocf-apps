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
	// Guest は運営向け(GET /api/ranking)でのみ使う。ユーザーを紐付けないまま遊んだ
	// クルーの1プレイならtrueで、IDはユーザーIDではなくクルー(reserv_member)のID。
	Guest bool `json:"guest,omitempty"`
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
		 SELECT id, name, high_score, icon, rank, false, false FROM ranked
		 WHERE rank <= $1
		 ORDER BY rank`, rankingSize)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	half := int64(rankingSize / 2)
	nearby, err := s.queryRanking(r.Context(),
		`WITH `+rankedUsers+`, me AS (SELECT rank FROM ranked WHERE id = $1)
		 SELECT ranked.id, ranked.name, ranked.high_score, ranked.icon, ranked.rank, false, false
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
		        ),
		        false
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
		 SELECT id, name, high_score, icon, rank, false, false FROM daily_ranked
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
// ランキング全体(ハイスコア上位limit件)と、今日(JST)のベストスコア上位、掲載人数。
// geofront向け(getRanking)と違い、ユーザーを紐付けないまま遊んだクルー(ゲスト)の
// プレイも1プレイ1件として混ぜる(会場モニターやスタッフ画面で、未登録の来場者の
// スコアも順位に出すため)。
type OverallRanking struct {
	// Overall はranked=trueのユーザーのハイスコアとゲストのプレイを降順に並べた上位limit件
	Overall []RankingEntry `json:"overall"`
	// Daily は今日(JST)のベストスコアとゲストの今日のプレイを降順に並べた上位limit件
	Daily []RankingEntry `json:"daily"`
	// Total はランキングに掲載されている人数(ユーザーのみ)
	Total int64 `json:"total"`
	// Guests はOverallに混ぜたゲストのプレイ件数
	Guests int64 `json:"guests"`
}

const (
	defaultOverallRankingLimit = 100
	maxOverallRankingLimit     = 500
)

// guestName はゲストのプレイをランキングに出すときの表示名。
const guestName = "ゲスト"

// guestPlays はユーザーを紐付けないまま遊んだクルーのプレイ(終了済みのshooting予約で
// Podを割り当てられ、スコアが入っているもの)を1プレイ1行で返すCTE。IDはクルー
// (reserv_member)のID、played_onはプレイが終わった日(JST)。
// 後からユーザーが紐付けられたクルーは、その時点でユーザーのハイスコアに反映される
// (reserv_members.goのapplyLateResult)ので、ここからは外れる。
const guestPlays = `guest_plays AS (
   SELECT m.id, sm.score AS high_score,
          (COALESCE(r.done_at, r.visit_at) AT TIME ZONE 'Asia/Tokyo')::date AS played_on
   FROM reserv_member m
   JOIN reserv_shooting_member sm ON sm.reserv_member_id = m.id
   JOIN reserv r ON r.id = m.reserv_id
   WHERE m.user_id IS NULL AND sm.pod_id IS NOT NULL AND sm.score > 0
         AND r.type = 'shooting' AND r.status = 'done'
 )`

// getOverallRanking はユーザーを指定せずランキング全体を返す。表示件数は
// クエリパラメータlimit(省略時100、上限500)で変えられる。
// 同点のときはユーザーをゲストより先に、その中ではIDの小さい順に並べる。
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
		`WITH `+guestPlays+`, entries AS (
		   SELECT u.id, u.name, s.high_score, u.icon, false AS guest
		   FROM users u JOIN user_shooting s ON s.user_id = u.id
		   WHERE s.ranked = true
		   UNION ALL
		   SELECT id, $2, high_score, 0::smallint, true FROM guest_plays
		 ), ranked AS (
		   SELECT *, ROW_NUMBER() OVER (ORDER BY high_score DESC, guest ASC, id ASC) AS rank
		   FROM entries
		 )
		 SELECT id, name, high_score, icon, rank, false, guest FROM ranked
		 WHERE rank <= $1
		 ORDER BY rank`, limit, guestName)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	daily, err := s.queryRanking(r.Context(),
		`WITH `+guestPlays+`, entries AS (
		   SELECT u.id, u.name, s.daily_high_score AS high_score, u.icon, false AS guest
		   FROM users u JOIN user_shooting s ON s.user_id = u.id
		   WHERE s.ranked = true AND s.daily_high_score > 0
		         AND s.daily_score_date = (now() AT TIME ZONE 'Asia/Tokyo')::date
		   UNION ALL
		   SELECT id, $2, high_score, 0::smallint, true FROM guest_plays
		   WHERE played_on = (now() AT TIME ZONE 'Asia/Tokyo')::date
		 ), daily_ranked AS (
		   SELECT *, ROW_NUMBER() OVER (ORDER BY high_score DESC, guest ASC, id ASC) AS rank
		   FROM entries
		 )
		 SELECT id, name, high_score, icon, rank, false, guest FROM daily_ranked
		 WHERE rank <= $1
		 ORDER BY rank`, limit, guestName)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	var total, guests int64
	if err := s.db.QueryRow(r.Context(),
		`WITH `+guestPlays+`
		 SELECT (SELECT count(*) FROM user_shooting WHERE ranked = true), (SELECT count(*) FROM guest_plays)`).
		Scan(&total, &guests); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	writeJSON(w, http.StatusOK, OverallRanking{Overall: overall, Daily: daily, Total: total, Guests: guests})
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
		if err := rows.Scan(&e.ID, &e.Name, &e.HighScore, &e.Icon, &e.Rank, &e.SameTeam, &e.Guest); err != nil {
			return nil, err
		}
		entries = append(entries, e)
	}
	return entries, rows.Err()
}
