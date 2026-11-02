package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"
)

// debrisKinds はコレクションのデブリ(全14種)。ゲーム(Unity)が結果に入れる種類名と同じ名前にする。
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

// recordDebris はゲームの結果のresultのうち、コレクションのデブリを回収済みにする。
// 最初に回収した日時を残すので、同じデブリをまた撃っても変わらない。
// 戻り値(メトリクス用)は今回初めて回収したデブリと、それで全種そろったかどうか。
func recordDebris(ctx context.Context, tx pgx.Tx, userID int64, result map[string]int64) (newDebris []string, completed bool, err error) {
	var found []string
	for _, kind := range debrisKinds {
		if result[kind] > 0 {
			found = append(found, kind)
		}
	}
	if len(found) == 0 {
		return nil, false, nil
	}
	rows, err := tx.Query(ctx,
		`INSERT INTO collected_debris (user_id, debris)
		 SELECT $1, unnest($2::text[])
		 ON CONFLICT DO NOTHING
		 RETURNING debris`, userID, found)
	if err != nil {
		return nil, false, err
	}
	newDebris, err = pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil || len(newDebris) == 0 {
		return newDebris, false, err
	}
	completed, err = collectionComplete(ctx, tx, userID)
	return newDebris, completed, err
}

// collectionComplete は全種そろっているか。
func collectionComplete(ctx context.Context, tx pgx.Tx, userID int64) (bool, error) {
	var count int
	if err := tx.QueryRow(ctx,
		`SELECT count(*) FROM collected_debris WHERE user_id = $1 AND debris = ANY($2)`,
		userID, debrisKinds).Scan(&count); err != nil {
		return false, err
	}
	return count == len(debrisKinds), nil
}

// loadCollection はユーザーが回収したデブリを、回収した順に読む。
func (s *server) loadCollection(ctx context.Context, userID int64) (Collection, error) {
	rows, err := s.db.Query(ctx,
		`SELECT debris, found_at FROM collected_debris
		 WHERE user_id = $1 AND debris = ANY($2)
		 ORDER BY found_at, debris`, userID, debrisKinds)
	if err != nil {
		return Collection{}, err
	}
	found, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (CollectedDebris, error) {
		var d CollectedDebris
		err := row.Scan(&d.Debris, &d.FoundAt)
		return d, err
	})
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return Collection{}, err
	}
	if found == nil {
		found = []CollectedDebris{}
	}
	return Collection{Total: len(debrisKinds), Found: found}, nil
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

	collection, err := s.loadCollection(r.Context(), id)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get collection")
		return
	}

	writeJSON(w, http.StatusOK, collection)
}

// setCollection は運営(mcc)がユーザーの回収済みデブリを直接書き換える。回収状況を
// 丸ごと置き換える(指定しなかったデブリは未回収に戻る)。既に回収済みのものは
// 最初に回収した日時を保つ(作り直さない)。
func (s *server) setCollection(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	var in struct {
		Debris []string `json:"debris"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid request body")
		return
	}
	for _, d := range in.Debris {
		if !slices.Contains(debrisKinds, d) {
			writeError(w, r, http.StatusBadRequest, "unknown debris: "+d)
			return
		}
	}

	tx, err := s.db.Begin(r.Context())
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update collection")
		return
	}
	defer tx.Rollback(r.Context())

	var exists bool
	if err := tx.QueryRow(r.Context(), `SELECT EXISTS (SELECT 1 FROM users WHERE id = $1)`, id).Scan(&exists); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update collection")
		return
	}
	if !exists {
		writeError(w, r, http.StatusNotFound, "user not found")
		return
	}

	if _, err := tx.Exec(r.Context(),
		`DELETE FROM collected_debris WHERE user_id = $1 AND NOT (debris = ANY($2::text[]))`,
		id, in.Debris); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update collection")
		return
	}
	if len(in.Debris) > 0 {
		if _, err := tx.Exec(r.Context(),
			`INSERT INTO collected_debris (user_id, debris)
			 SELECT $1, unnest($2::text[])
			 ON CONFLICT DO NOTHING`, id, in.Debris); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to update collection")
			return
		}
	}

	if err := tx.Commit(r.Context()); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update collection")
		return
	}
	recordCollectionOverridden(r.Context(), id, len(in.Debris))

	collection, err := s.loadCollection(r.Context(), id)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update collection")
		return
	}

	writeJSON(w, http.StatusOK, collection)
}
