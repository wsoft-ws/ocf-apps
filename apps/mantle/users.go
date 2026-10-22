package main

import (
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
