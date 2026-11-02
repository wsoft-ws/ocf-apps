package main

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"github.com/getsentry/sentry-go"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type server struct {
	db *pgxpool.Pool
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

func isUniqueViolation(err error, constraint string) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == constraint
}

func (s *server) healthz(w http.ResponseWriter, r *http.Request) {
	if err := s.db.Ping(r.Context()); err != nil {
		writeError(w, r, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	w.WriteHeader(http.StatusOK)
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
	mux.HandleFunc("GET /api/ranking", s.getOverallRanking)
	mux.HandleFunc("GET /api/users/{id}/ranking", s.getRanking)
	mux.HandleFunc("POST /api/users/{id}/friends", s.addFriend)
	mux.HandleFunc("GET /api/users/{id}/reservation", s.getUserReservation)
	mux.HandleFunc("GET /api/users/{id}/collection", s.getCollection)
	mux.HandleFunc("PUT /api/users/{id}/collection", s.setCollection)
	mux.HandleFunc("GET /api/friend-codes/{code}", s.getFriendCode)
	mux.HandleFunc("GET /api/attraction-settings", s.listAttractionSettings)
	mux.HandleFunc("PUT /api/attraction-settings/{type}", s.updateAttractionSetting)
	return mux
}
