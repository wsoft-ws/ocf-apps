package main

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"
)

type User struct {
	ID             int64   `json:"id"`
	Name           string  `json:"name"`
	Icon           int16   `json:"icon"`
	FriendCode     string  `json:"friend_code"`
	Ranked         bool    `json:"ranked"`
	Warhead        int16   `json:"warhead"`
	HighScore      int64   `json:"high_score,string"`
	AchievementIDs []int64 `json:"achievement_ids"`
	CollectableIDs []int64 `json:"collectable_ids"`
}

// userColumns/userFrom はUserをScanする列とJOIN元(scanUserと対応する)。
// usersとuser_shootingは1:1なので常にJOINしてフラットな形で返す。
const userColumns = `u.id, u.name, u.icon, u.friend_code,
	s.ranked, s.warhead, s.high_score, s.achievement_ids, s.collectable_ids`
const userFrom = `FROM users u JOIN user_shooting s ON s.user_id = u.id`

func scanUser(row pgx.Row, u *User) error {
	return row.Scan(&u.ID, &u.Name, &u.Icon, &u.FriendCode,
		&u.Ranked, &u.Warhead, &u.HighScore, &u.AchievementIDs, &u.CollectableIDs)
}

func validWarhead(w int16) bool {
	return w >= 0 && w <= 3
}

func validIcon(i int16) bool {
	return i >= 0 && i <= 10
}

// friendCodeRetries は新規ユーザーの知り合いコードが既存と衝突したときに作り直す回数。
const friendCodeRetries = 5

func (s *server) createUser(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name    string `json:"name"`
		Icon    *int16 `json:"icon"`
		Ranked  *bool  `json:"ranked"`
		Warhead *int16 `json:"warhead"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid request body")
		return
	}
	if in.Name == "" {
		writeError(w, r, http.StatusBadRequest, "name is required")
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
	// コレクター(10)は、コレクションを全種そろえたユーザーだけ選べる。新規ユーザーは
	// まだ何も回収していないので、常に選べない。
	if in.Icon != nil && *in.Icon == collectorIcon {
		writeError(w, r, http.StatusForbidden, "icon is locked")
		return
	}

	// usersとuser_shootingの挿入は1:1関係を保つため同一トランザクションで行う
	// (片方だけ成功して中断すると、JOIN必須のgetUser/getFriendCodeから見えない
	// 孤立したユーザーが残ってしまう)。friend_codeの衝突時だけこの対をリトライする。
	var userID int64
	var err error
	for range friendCodeRetries {
		var tx pgx.Tx
		tx, err = s.db.Begin(r.Context())
		if err != nil {
			break
		}

		err = tx.QueryRow(r.Context(),
			`INSERT INTO users (name, icon) VALUES ($1, COALESCE($2, 0)) RETURNING id`,
			in.Name, in.Icon).Scan(&userID)
		if isUniqueViolation(err, "users_friend_code_key") {
			tx.Rollback(r.Context())
			continue
		}
		if err != nil {
			tx.Rollback(r.Context())
			break
		}

		if _, err = tx.Exec(r.Context(),
			`INSERT INTO user_shooting (user_id, ranked, warhead) VALUES ($1, COALESCE($2, true), COALESCE($3, 0))`,
			userID, in.Ranked, in.Warhead); err != nil {
			tx.Rollback(r.Context())
			break
		}

		err = tx.Commit(r.Context())
		break
	}
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to create user")
		return
	}

	var out User
	if err := scanUser(s.db.QueryRow(r.Context(),
		`SELECT `+userColumns+` `+userFrom+` WHERE u.id = $1`, userID), &out); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to create user")
		return
	}
	recordUserCreated(r.Context(), out)

	writeJSON(w, http.StatusCreated, out)
}

func (s *server) listUsers(w http.ResponseWriter, r *http.Request) {
	rows, err := s.db.Query(r.Context(),
		`SELECT `+userColumns+` `+userFrom+` ORDER BY u.id`)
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
		`SELECT `+userColumns+` `+userFrom+` WHERE u.id = $1`, id), &u)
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
		Name      *string `json:"name"`
		Icon      *int16  `json:"icon"`
		Ranked    *bool   `json:"ranked"`
		Warhead   *int16  `json:"warhead"`
		HighScore *int64  `json:"high_score,string"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid request body")
		return
	}
	if in.Name != nil && *in.Name == "" {
		writeError(w, r, http.StatusBadRequest, "name must not be empty")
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

	// users/user_shootingへの2つのUPDATEは1:1関係を保つため同一トランザクションで
	// 行う(createUserと同じ理由。片方だけ成功して中断すると不整合な部分更新が残る)。
	tx, err := s.db.Begin(r.Context())
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update user")
		return
	}
	defer tx.Rollback(r.Context())

	// コレクター(10)は、コレクションを全種そろえたユーザーだけ選べる。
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
		`UPDATE users SET name = COALESCE($1, name), icon = COALESCE($2, icon) WHERE id = $3`,
		in.Name, in.Icon, id)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update user")
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, r, http.StatusNotFound, "user not found")
		return
	}

	// daily_high_scoreは「今日(JST)のベストスコア」。日付がまだ今日でなければ
	// 古い値を捨てて今回のスコアで始め、今日ならGREATESTで更新する。
	if _, err := tx.Exec(r.Context(),
		`UPDATE user_shooting SET
		   ranked = COALESCE($1, ranked),
		   warhead = COALESCE($2, warhead),
		   high_score = COALESCE($3, high_score),
		   daily_high_score = CASE
		     WHEN $3::BIGINT IS NULL THEN daily_high_score
		     WHEN daily_score_date IS DISTINCT FROM (now() AT TIME ZONE 'Asia/Tokyo')::date THEN $3::BIGINT
		     ELSE GREATEST(daily_high_score, $3::BIGINT)
		   END,
		   daily_score_date = CASE WHEN $3::BIGINT IS NULL THEN daily_score_date ELSE (now() AT TIME ZONE 'Asia/Tokyo')::date END
		 WHERE user_id = $4`,
		in.Ranked, in.Warhead, in.HighScore, id); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update user")
		return
	}

	if err := tx.Commit(r.Context()); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update user")
		return
	}
	var fields []string
	for _, f := range []struct {
		name string
		set  bool
	}{{"name", in.Name != nil}, {"icon", in.Icon != nil}, {"ranked", in.Ranked != nil}, {"warhead", in.Warhead != nil}, {"high_score", in.HighScore != nil}} {
		if f.set {
			fields = append(fields, f.name)
		}
	}
	recordUserUpdated(r.Context(), id, fields)

	var out User
	if err := scanUser(s.db.QueryRow(r.Context(),
		`SELECT `+userColumns+` `+userFrom+` WHERE u.id = $1`, id), &out); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update user")
		return
	}

	writeJSON(w, http.StatusOK, out)
}
