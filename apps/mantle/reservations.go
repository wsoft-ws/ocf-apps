package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/getsentry/sentry-go"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type server struct {
	db *pgxpool.Pool
}

type Reservation struct {
	ID        int64      `json:"id"`
	VisitAt   time.Time  `json:"visit_at"`
	IssuedAt  time.Time  `json:"issued_at"`
	Issuer    string     `json:"issuer"`
	State     string     `json:"state"`
	Attendees []Attendee `json:"attendees,omitempty"`
}

func validReservationState(state string) bool {
	switch state {
	case "ready", "playing", "completed", "cancelled":
		return true
	default:
		return false
	}
}

type Attendee struct {
	ID            int64            `json:"id"`
	ReservationID int64            `json:"reservation_id"`
	Nickname      *string          `json:"nickname,omitempty"`
	UserID        *int64           `json:"user_id,omitempty"`
	PodID         *int64           `json:"pod_id,omitempty"`
	Score         int64            `json:"score"`
	ShotsFired    int32            `json:"shots_fired"`
	ShotsHit      int32            `json:"shots_hit"`
	Hits          map[string]int64 `json:"hits"`
	User          *User            `json:"user,omitempty"`
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// writeErrorは全エラーレスポンスの唯一の経路。5xx(サーバー起因の失敗)は
// ここでまとめてSentryへ送る(呼び出し元ごとに送信漏れが出ないようにするため)。
func writeError(w http.ResponseWriter, r *http.Request, status int, msg string) {
	if status >= http.StatusInternalServerError {
		if hub := sentry.GetHubFromContext(r.Context()); hub != nil {
			hub.CaptureMessage(msg)
		}
	}
	writeJSON(w, status, map[string]string{"error": msg})
}

func pathID(w http.ResponseWriter, r *http.Request, name string) (int64, bool) {
	id, err := strconv.ParseInt(r.PathValue(name), 10, 64)
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid "+name)
		return 0, false
	}
	return id, true
}

func (s *server) healthz(w http.ResponseWriter, r *http.Request) {
	if err := s.db.Ping(r.Context()); err != nil {
		writeError(w, r, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	w.WriteHeader(http.StatusOK)
}

func (s *server) createReservation(w http.ResponseWriter, r *http.Request) {
	var in struct {
		VisitAt time.Time `json:"visit_at"`
		Issuer  string    `json:"issuer"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid request body")
		return
	}
	if in.VisitAt.IsZero() || in.Issuer == "" {
		writeError(w, r, http.StatusBadRequest, "visit_at and issuer are required")
		return
	}

	row := s.db.QueryRow(r.Context(),
		`INSERT INTO reservations (visit_at, issuer) VALUES ($1, $2)
		 RETURNING id, visit_at, issued_at, issuer, state`,
		in.VisitAt, in.Issuer)

	var out Reservation
	if err := row.Scan(&out.ID, &out.VisitAt, &out.IssuedAt, &out.Issuer, &out.State); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to create reservation")
		return
	}

	writeJSON(w, http.StatusCreated, out)
}

func (s *server) listReservations(w http.ResponseWriter, r *http.Request) {
	rows, err := s.db.Query(r.Context(),
		`SELECT id, visit_at, issued_at, issuer, state FROM reservations ORDER BY id`)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to list reservations")
		return
	}
	defer rows.Close()

	reservations := []Reservation{}
	for rows.Next() {
		var res Reservation
		if err := rows.Scan(&res.ID, &res.VisitAt, &res.IssuedAt, &res.Issuer, &res.State); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to list reservations")
			return
		}
		reservations = append(reservations, res)
	}

	writeJSON(w, http.StatusOK, reservations)
}

func (s *server) getReservation(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	var res Reservation
	err := s.db.QueryRow(r.Context(),
		`SELECT id, visit_at, issued_at, issuer, state FROM reservations WHERE id = $1`, id).
		Scan(&res.ID, &res.VisitAt, &res.IssuedAt, &res.Issuer, &res.State)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusNotFound, "reservation not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get reservation")
		return
	}

	rows, err := s.db.Query(r.Context(),
		`SELECT a.id, a.reservation_id, a.nickname, a.user_id, a.pod_id, a.score, a.shots_fired, a.shots_hit, a.hits, u.id, u.nickname, u.high_score, u.ranked, u.warhead
		 FROM attendees a
		 LEFT JOIN users u ON u.id = a.user_id
		 WHERE a.reservation_id = $1
		 ORDER BY a.id`, id)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get attendees")
		return
	}
	defer rows.Close()

	res.Attendees = []Attendee{}
	for rows.Next() {
		var a Attendee
		var userID *int64
		var userNickname *string
		var userHighScore *int64
		var userRanked *bool
		var userWarhead *int16
		if err := rows.Scan(&a.ID, &a.ReservationID, &a.Nickname, &a.UserID, &a.PodID, &a.Score, &a.ShotsFired, &a.ShotsHit, &a.Hits, &userID, &userNickname, &userHighScore, &userRanked, &userWarhead); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to get attendees")
			return
		}
		if userID != nil {
			a.User = &User{ID: *userID, Nickname: *userNickname, HighScore: *userHighScore, Ranked: *userRanked, Warhead: *userWarhead}
		}
		res.Attendees = append(res.Attendees, a)
	}

	writeJSON(w, http.StatusOK, res)
}

func (s *server) updateReservation(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	var in struct {
		VisitAt *time.Time `json:"visit_at"`
		Issuer  *string    `json:"issuer"`
		State   *string    `json:"state"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid request body")
		return
	}
	if in.State != nil && !validReservationState(*in.State) {
		writeError(w, r, http.StatusBadRequest, "state must be one of ready, playing, completed, cancelled")
		return
	}

	var res Reservation
	err := s.db.QueryRow(r.Context(),
		`UPDATE reservations SET
		   visit_at = COALESCE($1, visit_at),
		   issuer = COALESCE($2, issuer),
		   state = COALESCE($3, state)
		 WHERE id = $4
		 RETURNING id, visit_at, issued_at, issuer, state`,
		in.VisitAt, in.Issuer, in.State, id).
		Scan(&res.ID, &res.VisitAt, &res.IssuedAt, &res.Issuer, &res.State)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusNotFound, "reservation not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update reservation")
		return
	}

	writeJSON(w, http.StatusOK, res)
}

func (s *server) deleteReservation(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	tag, err := s.db.Exec(r.Context(), `DELETE FROM reservations WHERE id = $1`, id)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to delete reservation")
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, r, http.StatusNotFound, "reservation not found")
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (s *server) addAttendee(w http.ResponseWriter, r *http.Request) {
	reservationID, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	var in struct {
		Nickname *string `json:"nickname"`
	}
	if r.Body != nil {
		_ = json.NewDecoder(r.Body).Decode(&in)
	}

	var a Attendee
	err := s.db.QueryRow(r.Context(),
		// idはチームID(reservation_id)*10+チーム内連番。チームは最大3名なので連番は1~3で足りる。
		`INSERT INTO attendees (id, reservation_id, nickname)
		 SELECT $1 * 10 + available.d, $1, $2
		 FROM (
		     SELECT d FROM unnest(ARRAY[1, 2, 3]) AS d
		     WHERE d NOT IN (SELECT (id % 10)::int FROM attendees WHERE reservation_id = $1)
		     ORDER BY d LIMIT 1
		 ) AS available
		 WHERE (SELECT COUNT(*) FROM attendees WHERE reservation_id = $1) < 3
		 RETURNING id, reservation_id, nickname`,
		reservationID, in.Nickname).
		Scan(&a.ID, &a.ReservationID, &a.Nickname)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23503" { // foreign_key_violation
		writeError(w, r, http.StatusNotFound, "reservation not found")
		return
	} else if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusUnprocessableEntity, "attendee limit reached")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to add attendee")
		return
	}

	writeJSON(w, http.StatusCreated, a)
}

func (s *server) updateAttendee(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	var in struct {
		UserID     *int64           `json:"user_id"`
		PodID      *int64           `json:"pod_id"`
		Score      *int64           `json:"score"`
		ShotsFired *int32           `json:"shots_fired"`
		ShotsHit   *int32           `json:"shots_hit"`
		Hits       map[string]int64 `json:"hits"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid request body")
		return
	}
	if in.UserID == nil && in.PodID == nil && in.Score == nil && in.ShotsFired == nil && in.ShotsHit == nil && in.Hits == nil {
		writeError(w, r, http.StatusBadRequest, "no fields to update")
		return
	}

	tx, err := s.db.Begin(r.Context())
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update attendee")
		return
	}
	defer tx.Rollback(r.Context())

	// in.Hitsがnilのままpgxに渡すとjson null(SQL NULLではない)としてCOALESCEに渡り、
	// 既存の値を消してしまうため、nilのときはSQL NULLになる素のnilを渡す。
	var hitsArg any
	if in.Hits != nil {
		hitsArg = in.Hits
	}

	var a Attendee
	err = tx.QueryRow(r.Context(),
		`UPDATE attendees SET
		   user_id = COALESCE($1, user_id),
		   pod_id = COALESCE($2, pod_id),
		   score = COALESCE($3, score),
		   shots_fired = COALESCE($4, shots_fired),
		   shots_hit = COALESCE($5, shots_hit),
		   hits = COALESCE($6, hits)
		 WHERE id = $7
		 RETURNING id, reservation_id, nickname, user_id, pod_id, score, shots_fired, shots_hit, hits`,
		in.UserID, in.PodID, in.Score, in.ShotsFired, in.ShotsHit, hitsArg, id).
		Scan(&a.ID, &a.ReservationID, &a.Nickname, &a.UserID, &a.PodID, &a.Score, &a.ShotsFired, &a.ShotsHit, &a.Hits)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23503" { // foreign_key_violation
		writeError(w, r, http.StatusNotFound, "user not found")
		return
	} else if errors.As(err, &pgErr) && pgErr.Code == "23505" { // unique_violation
		writeError(w, r, http.StatusConflict, "user or pod is already assigned to this team")
		return
	} else if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusNotFound, "attendee not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update attendee")
		return
	}

	// ゲームの結果(スコア)は、その枠に割り当てられているユーザーのハイスコアとデイリーにも反映する
	if in.Score != nil && a.UserID != nil {
		if err := recordScore(r.Context(), tx, *a.UserID, *in.Score); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to record score")
			return
		}
	}

	// hitsにコレクションのデブリがあれば、そのユーザーの回収済みにする
	if in.Hits != nil && a.UserID != nil {
		if err := recordDebris(r.Context(), tx, *a.UserID, in.Hits); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to record collection")
			return
		}
	}

	if in.UserID != nil {
		if err := addTeamAcquaintances(r.Context(), tx, a.ReservationID, *in.UserID); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to update acquaintances")
			return
		}
	}

	if err := tx.Commit(r.Context()); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update attendee")
		return
	}

	writeJSON(w, http.StatusOK, a)
}

// addTeamAcquaintances は同じチーム(reservation)の既存メンバー全員と、今
// 割り当てられたユーザーを双方向の知り合いにする。attendeeの割り当てと同一
// トランザクションで実行し、途中で失敗しても割り当てだけが残らないようにする。
func addTeamAcquaintances(ctx context.Context, tx pgx.Tx, reservationID, userID int64) error {
	_, err := tx.Exec(ctx,
		`INSERT INTO acquaintances (user_id, acquaintance_id)
		 SELECT $1, other.user_id FROM attendees other
		 WHERE other.reservation_id = $2 AND other.user_id IS NOT NULL AND other.user_id != $1
		 UNION ALL
		 SELECT other.user_id, $1 FROM attendees other
		 WHERE other.reservation_id = $2 AND other.user_id IS NOT NULL AND other.user_id != $1
		 ON CONFLICT DO NOTHING`, userID, reservationID)
	return err
}

func (s *server) deleteAttendee(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	tag, err := s.db.Exec(r.Context(), `DELETE FROM attendees WHERE id = $1`, id)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to delete attendee")
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, r, http.StatusNotFound, "attendee not found")
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

// 公開APIは/api配下に置く。mccのnginxがこのprefixだけ内部Service経由で
// プロキシするため(mantleはexternalに公開しない)。/healthzはk8sのprobeが
// Service経由で直接叩くのでprefix不要。
func (s *server) routes() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", s.healthz)
	mux.HandleFunc("POST /api/reservations", s.createReservation)
	mux.HandleFunc("GET /api/reservations", s.listReservations)
	mux.HandleFunc("GET /api/reservations/{id}", s.getReservation)
	mux.HandleFunc("PATCH /api/reservations/{id}", s.updateReservation)
	mux.HandleFunc("DELETE /api/reservations/{id}", s.deleteReservation)
	mux.HandleFunc("POST /api/reservations/{id}/attendees", s.addAttendee)
	mux.HandleFunc("PATCH /api/attendees/{id}", s.updateAttendee)
	mux.HandleFunc("DELETE /api/attendees/{id}", s.deleteAttendee)
	mux.HandleFunc("POST /api/users", s.createUser)
	mux.HandleFunc("GET /api/users", s.listUsers)
	mux.HandleFunc("GET /api/users/{id}", s.getUser)
	mux.HandleFunc("PATCH /api/users/{id}", s.updateUser)
	mux.HandleFunc("GET /api/users/{id}/ranking", s.getRanking)
	mux.HandleFunc("POST /api/users/{id}/acquaintances", s.addAcquaintance)
	mux.HandleFunc("GET /api/users/{id}/reservation", s.getUserReservation)
	mux.HandleFunc("GET /api/users/{id}/collection", s.getCollection)
	mux.HandleFunc("GET /api/friend-codes/{code}", s.getFriendCode)
	return mux
}
