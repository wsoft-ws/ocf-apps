package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type User struct {
	ID         int64  `json:"id"`
	Nickname   string `json:"nickname"`
	HighScore  int64  `json:"high_score,string"`
	Ranked     bool   `json:"ranked"`
	Warhead    int16  `json:"warhead"`
	Icon       int16  `json:"icon"`
	FriendCode string `json:"friend_code"`
	// CrownUnlocked はデイリーランキングで1位になったことがあるか(アイコンのクラウンを選べる)。
	CrownUnlocked bool `json:"crown_unlocked"`
}

// userColumns はUserをScanする列の並び(scanUserと対応する)。
const userColumns = "id, nickname, high_score, ranked, warhead, icon, friend_code, crown_unlocked"

func scanUser(row pgx.Row, u *User) error {
	return row.Scan(&u.ID, &u.Nickname, &u.HighScore, &u.Ranked, &u.Warhead, &u.Icon, &u.FriendCode, &u.CrownUnlocked)
}

// crownIcon はデイリーランキングで1位になると選べるPodアイコン(クラウン)の番号。
const crownIcon = 9

// querier はpgxpool.Poolとpgx.Txのどちらでも使えるようにするためのinterface。
type querier interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}

// recordScore はプレイ1回分のスコアをユーザーに反映する。ハイスコアと今日(JST)のベストは
// 高いほうを残すので、同じ結果が2回届いても変わらない。反映した結果、今日のデイリーランキングで
// 1位(ランキングと同じく同点はIDの小さいほうが上)になったらクラウンを解放する。
func recordScore(ctx context.Context, q querier, userID, score int64) error {
	if _, err := q.Exec(ctx,
		`UPDATE users SET
		   high_score = GREATEST(high_score, $2),
		   daily_high_score = CASE
		     WHEN daily_score_date IS DISTINCT FROM (now() AT TIME ZONE 'Asia/Tokyo')::date THEN $2
		     ELSE GREATEST(daily_high_score, $2)
		   END,
		   daily_score_date = (now() AT TIME ZONE 'Asia/Tokyo')::date
		 WHERE id = $1`, userID, score); err != nil {
		return err
	}
	return unlockCrownIfDailyTop(ctx, q, userID)
}

// unlockCrownIfDailyTop は今日のデイリーランキングで1位ならクラウンを解放する(一度解放したら戻さない)。
func unlockCrownIfDailyTop(ctx context.Context, q querier, userID int64) error {
	_, err := q.Exec(ctx,
		`UPDATE users me SET crown_unlocked = true
		 WHERE me.id = $1 AND me.ranked AND me.daily_high_score > 0
		   AND me.daily_score_date = (now() AT TIME ZONE 'Asia/Tokyo')::date
		   AND NOT EXISTS (
		     SELECT 1 FROM users other
		     WHERE other.ranked AND other.id != me.id
		       AND other.daily_score_date = me.daily_score_date
		       AND (other.daily_high_score > me.daily_high_score
		            OR (other.daily_high_score = me.daily_high_score AND other.id < me.id))
		   )`, userID)
	return err
}

func validWarhead(w int16) bool {
	return w >= 0 && w <= 3
}

func validIcon(i int16) bool {
	return i >= 0 && i <= 10
}

// friendCodeRetries は新規ユーザーの知り合いコードが既存と衝突したときに作り直す回数。
const friendCodeRetries = 5

func isUniqueViolation(err error, constraint string) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == constraint
}

func (s *server) createUser(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Nickname  string `json:"nickname"`
		HighScore int64  `json:"high_score,string"`
		Ranked    *bool  `json:"ranked"`
		Warhead   *int16 `json:"warhead"`
		Icon      *int16 `json:"icon"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid request body")
		return
	}
	if in.Nickname == "" {
		writeError(w, r, http.StatusBadRequest, "nickname is required")
		return
	}
	if in.Warhead != nil && !validWarhead(*in.Warhead) {
		writeError(w, r, http.StatusBadRequest, "warhead must be between 0 and 3")
		return
	}
	if in.Icon != nil && !validIcon(*in.Icon) {
		writeError(w, r, http.StatusBadRequest, "icon must be between 0 and 10")
		return
	}
	if in.Icon != nil && (*in.Icon == crownIcon || *in.Icon == collectorIcon) {
		writeError(w, r, http.StatusForbidden, "icon is locked")
		return
	}

	var out User
	var err error
	for range friendCodeRetries {
		err = scanUser(s.db.QueryRow(r.Context(),
			`INSERT INTO users (nickname, high_score, ranked, warhead, icon)
			 VALUES ($1, $2, COALESCE($3, true), COALESCE($4, 0), COALESCE($5, 0))
			 RETURNING `+userColumns,
			in.Nickname, in.HighScore, in.Ranked, in.Warhead, in.Icon), &out)
		if !isUniqueViolation(err, "users_friend_code_key") {
			break
		}
	}
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to create user")
		return
	}

	writeJSON(w, http.StatusCreated, out)
}

func (s *server) listUsers(w http.ResponseWriter, r *http.Request) {
	rows, err := s.db.Query(r.Context(),
		`SELECT `+userColumns+` FROM users ORDER BY id`)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to list users")
		return
	}
	defer rows.Close()

	users := []User{}
	for rows.Next() {
		var u User
		if err := scanUser(rows, &u); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to list users")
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
	err := scanUser(s.db.QueryRow(r.Context(),
		`SELECT `+userColumns+` FROM users WHERE id = $1`, id), &u)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusNotFound, "user not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get user")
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
		Icon      *int16  `json:"icon"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid request body")
		return
	}
	if in.Nickname != nil && *in.Nickname == "" {
		writeError(w, r, http.StatusBadRequest, "nickname must not be empty")
		return
	}
	if in.Warhead != nil && !validWarhead(*in.Warhead) {
		writeError(w, r, http.StatusBadRequest, "warhead must be between 0 and 3")
		return
	}
	if in.Icon != nil && !validIcon(*in.Icon) {
		writeError(w, r, http.StatusBadRequest, "icon must be between 0 and 10")
		return
	}

	tx, err := s.db.Begin(r.Context())
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update user")
		return
	}
	defer tx.Rollback(r.Context())

	// クラウンはデイリーランキングで1位になったことがある人だけ選べる
	if in.Icon != nil && *in.Icon == crownIcon {
		var unlocked bool
		err := tx.QueryRow(r.Context(), `SELECT crown_unlocked FROM users WHERE id = $1 FOR UPDATE`, id).Scan(&unlocked)
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, r, http.StatusNotFound, "user not found")
			return
		} else if err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to update user")
			return
		}
		if !unlocked {
			writeError(w, r, http.StatusForbidden, "icon is locked")
			return
		}
	}
	// コレクターはコレクションを全種そろえた人だけ選べる
	if in.Icon != nil && *in.Icon == collectorIcon {
		complete, err := collectionComplete(r.Context(), tx, id)
		if err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to update user")
			return
		}
		if !complete {
			writeError(w, r, http.StatusForbidden, "icon is locked")
			return
		}
	}

	tag, err := tx.Exec(r.Context(),
		// daily_high_scoreは「今日(JST)のベストスコア」。日付がまだ今日でなければ
		// 古い値を捨てて今回のスコアで始め、今日ならGREATESTで更新する。
		`UPDATE users SET
		   nickname = COALESCE($1, nickname),
		   high_score = COALESCE($2, high_score),
		   ranked = COALESCE($3, ranked),
		   warhead = COALESCE($4, warhead),
		   icon = COALESCE($5, icon),
		   daily_high_score = CASE
		     WHEN $2::BIGINT IS NULL THEN daily_high_score
		     WHEN daily_score_date IS DISTINCT FROM (now() AT TIME ZONE 'Asia/Tokyo')::date THEN $2::BIGINT
		     ELSE GREATEST(daily_high_score, $2::BIGINT)
		   END,
		   daily_score_date = CASE WHEN $2::BIGINT IS NULL THEN daily_score_date ELSE (now() AT TIME ZONE 'Asia/Tokyo')::date END
		 WHERE id = $6`,
		in.Nickname, in.HighScore, in.Ranked, in.Warhead, in.Icon, id)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update user")
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, r, http.StatusNotFound, "user not found")
		return
	}
	if in.HighScore != nil {
		if err := unlockCrownIfDailyTop(r.Context(), tx, id); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to update user")
			return
		}
	}

	var u User
	if err := scanUser(tx.QueryRow(r.Context(), `SELECT `+userColumns+` FROM users WHERE id = $1`, id), &u); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update user")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update user")
		return
	}

	writeJSON(w, http.StatusOK, u)
}

type RankingEntry struct {
	Rank      int64  `json:"rank"`
	ID        int64  `json:"id"`
	Nickname  string `json:"nickname"`
	HighScore int64  `json:"high_score,string"`
	Icon      int16  `json:"icon"`
	// SameTeam はfriendsでのみ使う。自分と同じチーム(予約)のクルーならtrue
	SameTeam bool `json:"same_team,omitempty"`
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
   SELECT id, nickname, high_score, icon,
          ROW_NUMBER() OVER (ORDER BY high_score DESC, id ASC) AS rank
   FROM users WHERE ranked = true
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
		 SELECT id, nickname, high_score, icon, rank, false FROM ranked
		 WHERE rank <= $1
		 ORDER BY rank`, rankingSize)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	half := int64(rankingSize / 2)
	nearby, err := s.queryRanking(r.Context(),
		`WITH `+rankedUsers+`, me AS (SELECT rank FROM ranked WHERE id = $1)
		 SELECT ranked.id, ranked.nickname, ranked.high_score, ranked.icon, ranked.rank, false
		 FROM ranked, me
		 WHERE ranked.rank BETWEEN me.rank - $2 AND me.rank + $2
		 ORDER BY ranked.rank`, id, half)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	friends, err := s.queryRanking(r.Context(),
		`WITH `+rankedUsers+`
		 SELECT ranked.id, ranked.nickname, ranked.high_score, ranked.icon, ranked.rank,
		        ranked.id != $1 AND EXISTS (
		          SELECT 1 FROM attendees mine
		          JOIN attendees theirs ON theirs.reservation_id = mine.reservation_id
		          WHERE mine.user_id = $1 AND theirs.user_id = ranked.id
		        )
		 FROM ranked
		 WHERE id = $1 OR id IN (SELECT acquaintance_id FROM acquaintances WHERE user_id = $1)
		 ORDER BY rank`, id)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	daily, err := s.queryRanking(r.Context(),
		`WITH daily_ranked AS (
		   SELECT id, nickname, daily_high_score AS high_score, icon,
		          ROW_NUMBER() OVER (ORDER BY daily_high_score DESC, id ASC) AS rank
		   FROM users
		   WHERE ranked = true AND daily_high_score > 0
		         AND daily_score_date = (now() AT TIME ZONE 'Asia/Tokyo')::date
		 )
		 SELECT id, nickname, high_score, icon, rank, false FROM daily_ranked
		 WHERE rank <= $1
		 ORDER BY rank`, rankingSize)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	var total int64
	if err := s.db.QueryRow(r.Context(), `SELECT count(*) FROM users WHERE ranked = true`).Scan(&total); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get ranking")
		return
	}

	writeJSON(w, http.StatusOK, Ranking{Top: top, Nearby: nearby, Friends: friends, Daily: daily, Total: total})
}

// addAcquaintance は相手の知り合いコードを指定して知り合いを手動追加する
// (追加した側から見た一方向)。コードは大文字小文字を区別しない。
func (s *server) addAcquaintance(w http.ResponseWriter, r *http.Request) {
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

	_, err = s.db.Exec(r.Context(),
		`INSERT INTO acquaintances (user_id, acquaintance_id) VALUES ($1, $2)
		 ON CONFLICT DO NOTHING`, id, targetID)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23503" { // foreign_key_violation
		writeError(w, r, http.StatusNotFound, "user not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to add acquaintance")
		return
	}

	w.WriteHeader(http.StatusNoContent)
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
		if err := rows.Scan(&e.ID, &e.Nickname, &e.HighScore, &e.Icon, &e.Rank, &e.SameTeam); err != nil {
			return nil, err
		}
		entries = append(entries, e)
	}
	return entries, rows.Err()
}

// getUserReservation はユーザーがクルーとして入っているチーム(予約)を、
// GET /api/reservations/{id} と同じ形で返す。キャンセルされたチームは対象外。
// 複数のチームに入っている場合は、これから来る(または来場中の)チームのうち
// 一番早いもの、なければ直近のものを選ぶ。
func (s *server) getUserReservation(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	var reservationID int64
	err := s.db.QueryRow(r.Context(),
		`SELECT r.id FROM reservations r
		 JOIN attendees a ON a.reservation_id = r.id
		 WHERE a.user_id = $1 AND r.state != 'cancelled'
		 ORDER BY (r.visit_at < now() - interval '2 hours'),
		          CASE WHEN r.visit_at >= now() - interval '2 hours' THEN r.visit_at END ASC,
		          r.visit_at DESC
		 LIMIT 1`, id).Scan(&reservationID)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusNotFound, "reservation not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get reservation")
		return
	}

	r.SetPathValue("id", strconv.FormatInt(reservationID, 10))
	s.getReservation(w, r)
}

type FriendCodeOwner struct {
	ID         int64  `json:"id"`
	Nickname   string `json:"nickname"`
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
		 SELECT u.id, u.nickname, u.high_score, u.icon, u.friend_code, ranked.rank
		 FROM users u LEFT JOIN ranked ON ranked.id = u.id
		 WHERE u.friend_code = $1`, code).
		Scan(&o.ID, &o.Nickname, &o.HighScore, &o.Icon, &o.FriendCode, &o.Rank)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusNotFound, "user not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get user")
		return
	}

	writeJSON(w, http.StatusOK, o)
}
