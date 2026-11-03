package main

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type Member struct {
	ID       int64  `json:"id"`
	ReservID int64  `json:"reserv_id"`
	UserID   *int64 `json:"user_id,omitempty"`
	PodID    *int64 `json:"pod_id,omitempty"`
	Score    *int64 `json:"score,omitempty"`
	// Result はポインタにして「mistery型メンバー(shooting専用情報を持たない)→nilで
	// omitempty」と「shooting型メンバーでまだ結果がない→空マップ'{}'」を区別する
	// (map自体はomitemptyだと空マップも省略されてしまい、仕様上区別できない)。
	Result *map[string]int64 `json:"result,omitempty"`
	User   *User             `json:"user,omitempty"`
}

func (s *server) addAttendee(w http.ResponseWriter, r *http.Request) {
	reservID, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	// user_idは、ミステリーの勤務予定で予約番号を入力して自分を紐付けるときだけ送られる。
	// 空ボディ(受付がmisteryの人数分を先に作る一括追加)ではデコードに失敗するので無視する。
	var in struct {
		UserID *int64 `json:"user_id"`
	}
	_ = json.NewDecoder(r.Body).Decode(&in)

	tx, err := s.db.Begin(r.Context())
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to add attendee")
		return
	}
	defer tx.Rollback(r.Context())

	// FOR UPDATEでreserv行をロックし、同じ予約への同時addAttendeeを直列化する
	// (ロックしないとCOUNTチェックがTOCTOUになり、shootingの3名制限を超えて
	// 追加できてしまう。user_id指定時の「空き行への割り当てか新規作成か」の
	// 判定も、このロックのおかげで複数端末が同時に入力しても競合しない)。
	var reservType string
	err = tx.QueryRow(r.Context(), `SELECT type FROM reserv WHERE id = $1 FOR UPDATE`, reservID).Scan(&reservType)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusNotFound, "reservation not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to add attendee")
		return
	}

	var m Member
	claimed := false
	if in.UserID != nil {
		// 受付が人数分の未割当クルー行を先に作っている(ミステリーの予約番号入力での
		// 自己登録)ので、新規に増やす前に空き行へ割り当てる。
		err = tx.QueryRow(r.Context(),
			`UPDATE reserv_member SET user_id = $1
			 WHERE id = (SELECT id FROM reserv_member WHERE reserv_id = $2 AND user_id IS NULL ORDER BY id LIMIT 1)
			 RETURNING id, reserv_id, user_id`,
			*in.UserID, reservID).Scan(&m.ID, &m.ReservID, &m.UserID)
		if err == nil {
			claimed = true
		} else if isUniqueViolation(err, "reserv_member_reserv_id_user_id_key") {
			writeError(w, r, http.StatusConflict, "user is already assigned to this team")
			return
		} else if !errors.Is(err, pgx.ErrNoRows) {
			writeError(w, r, http.StatusInternalServerError, "failed to add attendee")
			return
		}
	}

	if !claimed {
		// shootingのみチーム最大3名。misteryは上限なし。空き行への割り当てでは
		// 人数が増えないのでこのチェックは対象外。
		if reservType == "shooting" {
			var count int
			if err := tx.QueryRow(r.Context(), `SELECT count(*) FROM reserv_member WHERE reserv_id = $1`, reservID).Scan(&count); err != nil {
				writeError(w, r, http.StatusInternalServerError, "failed to add attendee")
				return
			}
			if count >= 3 {
				writeError(w, r, http.StatusUnprocessableEntity, "attendee limit reached")
				return
			}
		}

		err = tx.QueryRow(r.Context(),
			`INSERT INTO reserv_member (reserv_id, user_id) VALUES ($1, $2) RETURNING id, reserv_id, user_id`,
			reservID, in.UserID).Scan(&m.ID, &m.ReservID, &m.UserID)
		if isUniqueViolation(err, "reserv_member_reserv_id_user_id_key") {
			writeError(w, r, http.StatusConflict, "user is already assigned to this team")
			return
		} else if err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to add attendee")
			return
		}

		if reservType == "shooting" {
			if _, err := tx.Exec(r.Context(),
				`INSERT INTO reserv_shooting_member (reserv_member_id, reserv_id) VALUES ($1, $2)`,
				m.ID, reservID); err != nil {
				writeError(w, r, http.StatusInternalServerError, "failed to add attendee")
				return
			}
		}
	}

	// user_id指定(予約番号入力での自己登録)では、updateAttendeeと同じく
	// 既に入っているチームメイトと相互に知り合いにする。
	var friendsAdded int64
	if in.UserID != nil {
		if friendsAdded, err = addTeamFriends(r.Context(), tx, reservID, *in.UserID); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to add attendee")
			return
		}
	}

	if err := tx.Commit(r.Context()); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to add attendee")
		return
	}
	recordAttendeeAdded(r.Context(), reservID, reservType, in.UserID != nil, claimed)
	recordFriendsAdded(r.Context(), "team", friendsAdded)

	writeJSON(w, http.StatusCreated, m)
}

func (s *server) updateAttendee(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	var in struct {
		UserID *int64           `json:"user_id"`
		PodID  *int64           `json:"pod_id"`
		Score  *int64           `json:"score"`
		Result map[string]int64 `json:"result"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid request body")
		return
	}
	if in.UserID == nil && in.PodID == nil && in.Score == nil && in.Result == nil {
		writeError(w, r, http.StatusBadRequest, "no fields to update")
		return
	}

	tx, err := s.db.Begin(r.Context())
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update attendee")
		return
	}
	defer tx.Rollback(r.Context())

	var m Member
	var prevPodID *int64
	if in.PodID != nil {
		// Podの割り当て回数をメトリクスに出すため、変更前のpod_idを読む(同じPodの
		// 再送は数えない)。mistery型メンバーは行が無いのでnilのまま。
		if err := tx.QueryRow(r.Context(),
			`SELECT pod_id FROM reserv_shooting_member WHERE reserv_member_id = $1`, id).Scan(&prevPodID); err != nil && !errors.Is(err, pgx.ErrNoRows) {
			writeError(w, r, http.StatusInternalServerError, "failed to update attendee")
			return
		}
	}
	err = tx.QueryRow(r.Context(),
		`UPDATE reserv_member SET user_id = COALESCE($1, user_id)
		 WHERE id = $2
		 RETURNING id, reserv_id, user_id`,
		in.UserID, id).Scan(&m.ID, &m.ReservID, &m.UserID)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23503" { // foreign_key_violation
		writeError(w, r, http.StatusNotFound, "user not found")
		return
	} else if isUniqueViolation(err, "reserv_member_reserv_id_user_id_key") {
		writeError(w, r, http.StatusConflict, "user is already assigned to this team")
		return
	} else if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusNotFound, "attendee not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update attendee")
		return
	}

	if in.PodID != nil || in.Score != nil || in.Result != nil {
		// in.Resultがnilのままpgxに渡すとjson null(SQL NULLではない)としてCOALESCEに
		// 渡り、既存の値を消してしまうため、nilのときはSQL NULLになる素のnilを渡す。
		var resultArg any
		if in.Result != nil {
			resultArg = in.Result
		}

		err = tx.QueryRow(r.Context(),
			`UPDATE reserv_shooting_member SET
			   pod_id = COALESCE($1, pod_id),
			   score = COALESCE($2, score),
			   result = COALESCE($3, result)
			 WHERE reserv_member_id = $4
			 RETURNING pod_id, score, result`,
			in.PodID, in.Score, resultArg, id).Scan(&m.PodID, &m.Score, &m.Result)
		if isUniqueViolation(err, "reserv_shooting_member_reserv_id_pod_id_key") {
			writeError(w, r, http.StatusConflict, "pod is already assigned to this team")
			return
		} else if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, r, http.StatusBadRequest, "this attendee does not belong to a shooting reservation")
			return
		} else if err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to update attendee")
			return
		}
	}

	// 終了済み(done)の予約のクルーにユーザーが紐付けられたら、そのプレイの結果を
	// ハイスコア・ミッションに反映する(done時点で未紐付けだったクルーの取りこぼし対策)。
	if in.UserID != nil {
		if err := applyLateResult(r.Context(), tx, m.ID, *in.UserID); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to update attendee")
			return
		}
	}

	// resultにコレクションのデブリがあれば、そのユーザーの回収済みにする。
	// resultが先に届いていて、後からユーザーが紐付けられた場合(ゲーム後に求人票の
	// QRを読んだ等)は、保存済みのresultから回収済みにする(同じデブリは重複しない)。
	debrisResult := in.Result
	if debrisResult == nil && in.UserID != nil {
		if err := tx.QueryRow(r.Context(),
			`SELECT result FROM reserv_shooting_member WHERE reserv_member_id = $1 AND pod_id IS NOT NULL`, m.ID).
			Scan(&debrisResult); err != nil && !errors.Is(err, pgx.ErrNoRows) {
			writeError(w, r, http.StatusInternalServerError, "failed to record collection")
			return
		}
	}
	var newDebris []string
	var collectionCompleted bool
	if debrisResult != nil && m.UserID != nil {
		if newDebris, collectionCompleted, err = recordDebris(r.Context(), tx, *m.UserID, debrisResult); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to record collection")
			return
		}
	}

	var friendsAdded int64
	if in.UserID != nil {
		if friendsAdded, err = addTeamFriends(r.Context(), tx, m.ReservID, *in.UserID); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to update friends")
			return
		}
	}

	if err := tx.Commit(r.Context()); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update attendee")
		return
	}
	var fields []string
	for _, f := range []struct {
		name string
		set  bool
	}{{"user", in.UserID != nil}, {"pod", in.PodID != nil}, {"score", in.Score != nil}, {"result", in.Result != nil}} {
		if f.set {
			fields = append(fields, f.name)
		}
	}
	recordAttendeeUpdated(r.Context(), m, fields, in.PodID != nil && optInt(prevPodID) != *in.PodID)
	if m.UserID != nil {
		recordDebrisCollected(r.Context(), *m.UserID, newDebris, collectionCompleted)
	}
	recordFriendsAdded(r.Context(), "team", friendsAdded)

	writeJSON(w, http.StatusOK, m)
}

func (s *server) deleteAttendee(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	var reservID int64
	var reservType string
	err := s.db.QueryRow(r.Context(),
		`DELETE FROM reserv_member m USING reserv r
		 WHERE m.id = $1 AND r.id = m.reserv_id
		 RETURNING m.reserv_id, r.type`, id).Scan(&reservID, &reservType)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusNotFound, "attendee not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to delete attendee")
		return
	}
	recordAttendeeRemoved(r.Context(), reservID, reservType)

	w.WriteHeader(http.StatusNoContent)
}
