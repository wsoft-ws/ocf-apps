package main

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
)

// debrisKinds はコレクションのデブリ(全14種)。ゲーム(Unity)が結果のhitsに入れる種類名と同じ名前にする。
// 並び順がコレクションの番号(No.01〜14)になる。
var debrisKinds = []string{
	"antenna",
	"battery",
	"pod",
	"supply",
	"solar",
	"xenon",
	"suit",
	"record",
	"bolt",
	"tire",
	"arm",
	"wrench",
	"ratchet",
	"hammer",
}

// collectorIcon はコレクションを全種そろえると選べるPodアイコン(コレクター)の番号。
const collectorIcon = 10

type CollectedDebris struct {
	Debris  string    `json:"debris"`
	FoundAt time.Time `json:"found_at"`
}

type Collection struct {
	Total int               `json:"total"`
	Found []CollectedDebris `json:"found"`
}

// recordDebris はゲームの結果のhitsのうち、コレクションのデブリを回収済みにする。
// 最初に回収した日時を残すので、同じデブリをまた撃っても変わらない。
func recordDebris(ctx context.Context, q querier, userID int64, hits map[string]int64) error {
	var found []string
	for _, kind := range debrisKinds {
		if hits[kind] > 0 {
			found = append(found, kind)
		}
	}
	if len(found) == 0 {
		return nil
	}
	_, err := q.Exec(ctx,
		`INSERT INTO collected_debris (user_id, debris)
		 SELECT $1, unnest($2::text[])
		 ON CONFLICT DO NOTHING`, userID, found)
	return err
}

// collectionComplete は全種そろっているか。
func collectionComplete(ctx context.Context, q pgx.Tx, userID int64) (bool, error) {
	var count int
	if err := q.QueryRow(ctx,
		`SELECT count(*) FROM collected_debris WHERE user_id = $1 AND debris = ANY($2)`,
		userID, debrisKinds).Scan(&count); err != nil {
		return false, err
	}
	return count == len(debrisKinds), nil
}

// getCollection はユーザーが回収したデブリを、回収した順に返す。
func (s *server) getCollection(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	var exists bool
	if err := s.db.QueryRow(r.Context(), `SELECT EXISTS (SELECT 1 FROM users WHERE id = $1)`, id).Scan(&exists); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get collection")
		return
	}
	if !exists {
		writeError(w, r, http.StatusNotFound, "user not found")
		return
	}

	rows, err := s.db.Query(r.Context(),
		`SELECT debris, found_at FROM collected_debris
		 WHERE user_id = $1 AND debris = ANY($2)
		 ORDER BY found_at, debris`, id, debrisKinds)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get collection")
		return
	}
	found, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (CollectedDebris, error) {
		var d CollectedDebris
		err := row.Scan(&d.Debris, &d.FoundAt)
		return d, err
	})
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusInternalServerError, "failed to get collection")
		return
	}
	if found == nil {
		found = []CollectedDebris{}
	}

	writeJSON(w, http.StatusOK, Collection{Total: len(debrisKinds), Found: found})
}
