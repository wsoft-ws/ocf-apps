package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// addFriend は相手の知り合いコードを指定して知り合いを手動追加する
// (追加した側から見た一方向)。コードは大文字小文字を区別しない。
func (s *server) addFriend(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	var in struct {
		Code string `json:"code"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid request body")
		return
	}
	code := strings.ToUpper(strings.TrimSpace(in.Code))
	if code == "" {
		writeError(w, r, http.StatusBadRequest, "code is required")
		return
	}

	var targetID int64
	err := s.db.QueryRow(r.Context(), `SELECT id FROM users WHERE friend_code = $1`, code).Scan(&targetID)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusNotFound, "user not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to search users")
		return
	}
	if targetID == id {
		writeError(w, r, http.StatusBadRequest, "cannot add yourself")
		return
	}

	tag, err := s.db.Exec(r.Context(),
		`INSERT INTO user_friends (user_id, friend_id) VALUES ($1, $2)
		 ON CONFLICT DO NOTHING`, id, targetID)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23503" { // foreign_key_violation
		writeError(w, r, http.StatusNotFound, "user not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to add friend")
		return
	}
	recordFriendsAdded(r.Context(), "code", tag.RowsAffected())

	w.WriteHeader(http.StatusNoContent)
}

// addTeamFriends は同じチーム(reserv)の既存メンバー全員と、今割り当てられた
// ユーザーを双方向の知り合いにする。メンバーの割り当てと同一トランザクションで
// 実行し、途中で失敗しても割り当てだけが残らないようにする。
// 戻り値は新たに追加された知り合い関係(一方向を1件)の数。
func addTeamFriends(ctx context.Context, tx pgx.Tx, reservID, userID int64) (int64, error) {
	tag, err := tx.Exec(ctx,
		`INSERT INTO user_friends (user_id, friend_id)
		 SELECT $1, other.user_id FROM reserv_member other
		 WHERE other.reserv_id = $2 AND other.user_id IS NOT NULL AND other.user_id != $1
		 UNION ALL
		 SELECT other.user_id, $1 FROM reserv_member other
		 WHERE other.reserv_id = $2 AND other.user_id IS NOT NULL AND other.user_id != $1
		 ON CONFLICT DO NOTHING`, userID, reservID)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

type FriendCodeOwner struct {
	ID         int64  `json:"id"`
	Name       string `json:"name"`
	HighScore  int64  `json:"high_score,string"`
	Icon       int16  `json:"icon"`
	FriendCode string `json:"friend_code"`
	// Rank はランキング掲載中なら全体の順位。未掲載ならnull
	Rank *int64 `json:"rank"`
}

// getFriendCode は知り合いコードの持ち主を返す(追加前の確認用)。
// コードは大文字小文字を区別しない。
func (s *server) getFriendCode(w http.ResponseWriter, r *http.Request) {
	code := strings.ToUpper(strings.TrimSpace(r.PathValue("code")))

	var o FriendCodeOwner
	err := s.db.QueryRow(r.Context(),
		`WITH `+rankedUsers+`
		 SELECT u.id, u.name, s.high_score, u.icon, u.friend_code, ranked.rank
		 FROM users u
		 JOIN user_shooting s ON s.user_id = u.id
		 LEFT JOIN ranked ON ranked.id = u.id
		 WHERE u.friend_code = $1`, code).
		Scan(&o.ID, &o.Name, &o.HighScore, &o.Icon, &o.FriendCode, &o.Rank)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusNotFound, "user not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get user")
		return
	}

	writeJSON(w, http.StatusOK, o)
}
