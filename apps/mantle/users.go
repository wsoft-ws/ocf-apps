package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"
)

type User struct {
	ID        int64  `json:"id"`
	Nickname  string `json:"nickname"`
	HighScore int64  `json:"high_score,string"`
	Ranked    bool   `json:"ranked"`
	Warhead   int16  `json:"warhead"`
}

func validWarhead(w int16) bool {
	return w >= 0 && w <= 3
}

func (s *server) createUser(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Nickname  string `json:"nickname"`
		HighScore int64  `json:"high_score,string"`
		Ranked    *bool  `json:"ranked"`
		Warhead   *int16 `json:"warhead"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if in.Nickname == "" {
		writeError(w, http.StatusBadRequest, "nickname is required")
		return
	}
	if in.Warhead != nil && !validWarhead(*in.Warhead) {
		writeError(w, http.StatusBadRequest, "warhead must be between 0 and 3")
		return
	}

	var out User
	err := s.db.QueryRow(r.Context(),
		`INSERT INTO users (nickname, high_score, ranked, warhead)
		 VALUES ($1, $2, COALESCE($3, true), COALESCE($4, 0))
		 RETURNING id, nickname, high_score, ranked, warhead`,
		in.Nickname, in.HighScore, in.Ranked, in.Warhead).
		Scan(&out.ID, &out.Nickname, &out.HighScore, &out.Ranked, &out.Warhead)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create user")
		return
	}

	writeJSON(w, http.StatusCreated, out)
}

func (s *server) listUsers(w http.ResponseWriter, r *http.Request) {
	rows, err := s.db.Query(r.Context(),
		`SELECT id, nickname, high_score, ranked, warhead FROM users ORDER BY id`)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list users")
		return
	}
	defer rows.Close()

	users := []User{}
	for rows.Next() {
		var u User
		if err := rows.Scan(&u.ID, &u.Nickname, &u.HighScore, &u.Ranked, &u.Warhead); err != nil {
			writeError(w, http.StatusInternalServerError, "failed to list users")
			return
		}
		users = append(users, u)
	}

	writeJSON(w, http.StatusOK, users)
}

func (s *server) getUser(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	var u User
	err := s.db.QueryRow(r.Context(),
		`SELECT id, nickname, high_score, ranked, warhead FROM users WHERE id = $1`, id).
		Scan(&u.ID, &u.Nickname, &u.HighScore, &u.Ranked, &u.Warhead)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "user not found")
		return
	} else if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to get user")
		return
	}

	writeJSON(w, http.StatusOK, u)
}

func (s *server) updateUser(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	var in struct {
		Nickname  *string `json:"nickname"`
		HighScore *int64  `json:"high_score,string"`
		Ranked    *bool   `json:"ranked"`
		Warhead   *int16  `json:"warhead"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if in.Nickname != nil && *in.Nickname == "" {
		writeError(w, http.StatusBadRequest, "nickname must not be empty")
		return
	}
	if in.Warhead != nil && !validWarhead(*in.Warhead) {
		writeError(w, http.StatusBadRequest, "warhead must be between 0 and 3")
		return
	}

	var u User
	err := s.db.QueryRow(r.Context(),
		`UPDATE users SET
		   nickname = COALESCE($1, nickname),
		   high_score = COALESCE($2, high_score),
		   ranked = COALESCE($3, ranked),
		   warhead = COALESCE($4, warhead)
		 WHERE id = $5
		 RETURNING id, nickname, high_score, ranked, warhead`,
		in.Nickname, in.HighScore, in.Ranked, in.Warhead, id).
		Scan(&u.ID, &u.Nickname, &u.HighScore, &u.Ranked, &u.Warhead)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "user not found")
		return
	} else if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update user")
		return
	}

	writeJSON(w, http.StatusOK, u)
}

type RankingEntry struct {
	Rank      int64  `json:"rank"`
	ID        int64  `json:"id"`
	Nickname  string `json:"nickname"`
	HighScore int64  `json:"high_score,string"`
}

type Ranking struct {
	Top    []RankingEntry `json:"top"`
	Nearby []RankingEntry `json:"nearby"`
}

const rankingSize = 15

// getRanking はranked=trueのユーザーをハイスコア降順で並べ、上位15人(top)と
// 指定ユーザーを中心とした周囲15人(nearby、上下7人+自分)を返す。指定ユーザーが
// 未掲載/未登録の場合、nearbyは空になる。
func (s *server) getRanking(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	top, err := s.queryRanking(r.Context(),
		`SELECT id, nickname, high_score, rank FROM (
		   SELECT id, nickname, high_score,
		          ROW_NUMBER() OVER (ORDER BY high_score DESC, id ASC) AS rank
		   FROM users WHERE ranked = true
		 ) ranked
		 WHERE rank <= $1
		 ORDER BY rank`, rankingSize)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	half := int64(rankingSize / 2)
	nearby, err := s.queryRanking(r.Context(),
		`WITH ranked AS (
		   SELECT id, nickname, high_score,
		          ROW_NUMBER() OVER (ORDER BY high_score DESC, id ASC) AS rank
		   FROM users WHERE ranked = true
		 ), me AS (SELECT rank FROM ranked WHERE id = $1)
		 SELECT ranked.id, ranked.nickname, ranked.high_score, ranked.rank
		 FROM ranked, me
		 WHERE ranked.rank BETWEEN me.rank - $2 AND me.rank + $2
		 ORDER BY ranked.rank`, id, half)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	writeJSON(w, http.StatusOK, Ranking{Top: top, Nearby: nearby})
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
		if err := rows.Scan(&e.ID, &e.Nickname, &e.HighScore, &e.Rank); err != nil {
			return nil, err
		}
		entries = append(entries, e)
	}
	return entries, rows.Err()
}
