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
}

func (s *server) createUser(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Nickname  string `json:"nickname"`
		HighScore int64  `json:"high_score,string"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if in.Nickname == "" {
		writeError(w, http.StatusBadRequest, "nickname is required")
		return
	}

	var out User
	err := s.db.QueryRow(r.Context(),
		`INSERT INTO users (nickname, high_score) VALUES ($1, $2)
		 RETURNING id, nickname, high_score`,
		in.Nickname, in.HighScore).
		Scan(&out.ID, &out.Nickname, &out.HighScore)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create user")
		return
	}

	writeJSON(w, http.StatusCreated, out)
}

func (s *server) listUsers(w http.ResponseWriter, r *http.Request) {
	rows, err := s.db.Query(r.Context(),
		`SELECT id, nickname, high_score FROM users ORDER BY id`)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list users")
		return
	}
	defer rows.Close()

	users := []User{}
	for rows.Next() {
		var u User
		if err := rows.Scan(&u.ID, &u.Nickname, &u.HighScore); err != nil {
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
		`SELECT id, nickname, high_score FROM users WHERE id = $1`, id).
		Scan(&u.ID, &u.Nickname, &u.HighScore)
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
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if in.Nickname != nil && *in.Nickname == "" {
		writeError(w, http.StatusBadRequest, "nickname must not be empty")
		return
	}

	var u User
	err := s.db.QueryRow(r.Context(),
		`UPDATE users SET
		   nickname = COALESCE($1, nickname),
		   high_score = COALESCE($2, high_score)
		 WHERE id = $3
		 RETURNING id, nickname, high_score`,
		in.Nickname, in.HighScore, id).
		Scan(&u.ID, &u.Nickname, &u.HighScore)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "user not found")
		return
	} else if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update user")
		return
	}

	writeJSON(w, http.StatusOK, u)
}
