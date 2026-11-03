package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"sort"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
)

type Reservation struct {
	ID           int64            `json:"id"`
	VisitAt      time.Time        `json:"visit_at"`
	CreatedAt    time.Time        `json:"created_at"`
	DoneAt       *time.Time       `json:"done_at,omitempty"`
	PlayingAt    *time.Time       `json:"playing_at,omitempty"`
	Issuer       string           `json:"issuer"`
	Status       string           `json:"status"`
	Type         string           `json:"type"`
	TableID      *int64           `json:"table_id,omitempty"`
	CheckpointID *int64           `json:"checkpoint_id,omitempty"`
	Progress     *MisteryProgress `json:"progress,omitempty"`
	Members      []Member         `json:"members,omitempty"`
	// MemberCount はlistReservationsのみ返す(詳細はMembersの件数で分かるため省略する)。
	MemberCount *int64 `json:"member_count,omitempty"`
}

// MisteryProgress はgeofront側の謎解き進行(mistery-progress.ts の Progress)のうち、
// チームの複数端末間で合わせる必要がある項目だけを持つ。ClearedAt/StartedAtはJSの
// Date.now()と揃えてエポックミリ秒。
// ClearedAt/StartedAtにomitemptyを付けない: geofront側はnull(未設定)を明示的に
// 送ってくるが、omitemptyだとnil(未クリア等)のときキー自体が消え、クライアントの
// `local ?? remote`マージがundefinedを拾ってnullのはずの値を巻き戻せなくする
// (isCleared/isStartedがnullとの比較のため、未クリアなのにクリア済みと誤判定する)。
type MisteryProgress struct {
	Stage     int      `json:"stage"`
	Found     []string `json:"found"`
	Approved  bool     `json:"approved"`
	ClearedAt *int64   `json:"cleared_at"`
	StartedAt *int64   `json:"started_at"`
	// HintsUsed はチームの誰かが一度でも開いたヒントのキー(geofrontのhintsUsedのキー、
	// 「段階-番号-1/2」)。mccの謎解き管理でヒントを使った回数(件数)を出すために使う。
	// 前進のみの報告では既存の値と和集合をとる(mergeHintsUsed)。
	HintsUsed []string `json:"hints_used"`
}

// mergeHintsUsed は前進のみの報告で、既に保存されているヒントを落とさないよう
// 送られてきたhints_usedに既存のhints_usedを足す(順序は既存→新規)。
// ヒントは一度開いたら減らないので、チーム内の端末が別々に開いた分も全部数える。
func mergeHintsUsed(stored, incoming []string) []string {
	if len(stored) == 0 {
		return incoming
	}
	seen := make(map[string]bool, len(stored)+len(incoming))
	merged := make([]string, 0, len(stored)+len(incoming))
	for _, list := range [][]string{stored, incoming} {
		for _, k := range list {
			if !seen[k] {
				seen[k] = true
				merged = append(merged, k)
			}
		}
	}
	return merged
}

func validReservationStatus(status string) bool {
	switch status {
	case "accepted", "playing", "done", "canceled", "error":
		return true
	default:
		return false
	}
}

// reservationStatusRank は前進のみ(advance_only)の更新で、statusが前に進む更新か
// どうかを判定するための順序。accepted→playing→doneの一方向だけを許す。
// canceled/errorは運営が手動で付ける終端状態なので、自動報告では上書きしない(-1)。
func reservationStatusRank(status string) int {
	switch status {
	case "accepted":
		return 0
	case "playing":
		return 1
	case "done":
		return 2
	default: // canceled, error
		return -1
	}
}

// maxMisteryCheckpoint はcheckpoint_idの最大値(クリア)。0〜11の対応はgeofrontの
// checkpointOf(mistery-progress.ts)・mccのMISTERY_CHECKPOINT_LABELSと同じ。
const maxMisteryCheckpoint = 11

func validReservationType(t string) bool {
	switch t {
	case "mistery", "shooting":
		return true
	default:
		return false
	}
}

// reservationSlotMinutes はアトラクションごとのスケジュール表1枠の幅(分)
// (mcc側のRESERVATION_SLOT_MINUTESと同じ)。同じ枠を使う予約数が多重予約チェックの
// 対象になる。シューティングは短時間入れ替え制で15分、ミステリーは1チーム1時間
// 貸し切りなので60分。
func reservationSlotMinutes(t string) int {
	switch t {
	case "mistery":
		return 60
	default:
		return 15
	}
}

// reservationCapacity はアトラクションごとに同一枠へ同時に入れられる予約数。
// シューティングは筐体1台なので1、謎解きはテーブルが複数あるので6まで許容する。
func reservationCapacity(t string) int {
	switch t {
	case "shooting":
		return 1
	case "mistery":
		return 6
	default:
		return 1
	}
}

var errReservationSlotFull = errors.New("reservation slot full")

// checkReservationSlotCapacity は、typeの予約をvisitAtの枠(reservationSlotMinutes(type)分)
// に1件追加/移動しても容量を超えないか確認する。excludeIDは移動元の予約自身(更新時)を
// 数え直しから除くため(0を渡せば何も除外しない。新規作成時はidがまだ無いので常に0でよい)。
//
// 単純に「重なる予約の件数」を数えるのではなく、既存の予約+この予約を開始/終了の
// 境界でスイープし、瞬間ごとの同時占有数の最大値(ピーク)を見る。枠の幅より
// 短い間隔で予約が連続していると、互いには重ならない予約同士もまとめて「重なる」
// と数えてしまい、実際には空きがあるのに満杯と誤判定するため。
func checkReservationSlotCapacity(ctx context.Context, tx pgx.Tx, reservType string, visitAt time.Time, excludeID int64) error {
	// typeごとにロックし、容量チェックと直後の書き込みの間に別リクエストが
	// 同じ枠へ割り込む競合(枠の数え過ごし)を防ぐ。
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtext($1))`, reservType); err != nil {
		return err
	}

	slotMinutes := reservationSlotMinutes(reservType)

	rows, err := tx.Query(ctx,
		`SELECT visit_at FROM reserv
		 WHERE type = $1 AND id != $2 AND status NOT IN ('canceled', 'error')
		   AND visit_at > $3::timestamptz - make_interval(mins => $4)
		   AND visit_at < $3::timestamptz + make_interval(mins => $4)`,
		reservType, excludeID, visitAt, slotMinutes)
	if err != nil {
		return err
	}
	defer rows.Close()

	duration := time.Duration(slotMinutes) * time.Minute
	type boundary struct {
		at    time.Time
		delta int
	}
	bounds := []boundary{{visitAt, 1}, {visitAt.Add(duration), -1}}
	for rows.Next() {
		var at time.Time
		if err := rows.Scan(&at); err != nil {
			return err
		}
		bounds = append(bounds, boundary{at, 1}, boundary{at.Add(duration), -1})
	}
	if err := rows.Err(); err != nil {
		return err
	}

	sort.Slice(bounds, func(i, j int) bool {
		if !bounds[i].at.Equal(bounds[j].at) {
			return bounds[i].at.Before(bounds[j].at)
		}
		return bounds[i].delta < bounds[j].delta // 半開区間なので同時刻は終了(-1)を開始(+1)より先に処理する
	})

	occupancy := 0
	for _, b := range bounds {
		occupancy += b.delta
		if occupancy > reservationCapacity(reservType) {
			return errReservationSlotFull
		}
	}
	return nil
}

func (s *server) createReservation(w http.ResponseWriter, r *http.Request) {
	var in struct {
		VisitAt time.Time `json:"visit_at"`
		Issuer  string    `json:"issuer"`
		Type    string    `json:"type"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid request body")
		return
	}
	if in.VisitAt.IsZero() || in.Issuer == "" {
		writeError(w, r, http.StatusBadRequest, "visit_at and issuer are required")
		return
	}
	if !validReservationType(in.Type) {
		writeError(w, r, http.StatusBadRequest, "type must be one of mistery, shooting")
		return
	}

	tx, err := s.db.Begin(r.Context())
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to create reservation")
		return
	}
	defer tx.Rollback(r.Context())

	if err := checkReservationSlotCapacity(r.Context(), tx, in.Type, in.VisitAt, 0); err != nil {
		if errors.Is(err, errReservationSlotFull) {
			recordSlotFull(r.Context(), in.Type, "create")
			writeError(w, r, http.StatusConflict, "no room left in this slot")
		} else {
			writeError(w, r, http.StatusInternalServerError, "failed to create reservation")
		}
		return
	}

	row := tx.QueryRow(r.Context(),
		`INSERT INTO reserv (visit_at, issuer, type) VALUES ($1, $2, $3)
		 RETURNING id, visit_at, created_at, issuer, status, type`,
		in.VisitAt, in.Issuer, in.Type)

	var out Reservation
	if err := row.Scan(&out.ID, &out.VisitAt, &out.CreatedAt, &out.Issuer, &out.Status, &out.Type); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to create reservation")
		return
	}

	if err := tx.Commit(r.Context()); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to create reservation")
		return
	}
	recordReservationCreated(r.Context(), out)

	writeJSON(w, http.StatusCreated, out)
}

func (s *server) listReservations(w http.ResponseWriter, r *http.Request) {
	// mcc側のスケジュール表はmisteryをtable_idでレーン分けして表示するので、
	// 一覧でもreserv_mistery_teamをJOINしてtable_idを返す。謎解き管理ページが
	// テーブルごとの進捗(checkpoint_id/progress)を一覧だけで出せるよう、それらも返す。人数はmcc側のバッジ表示用で、
	// 一覧では詳細(getReservation)のようにMembersをフルJOINせず件数だけ返す。
	rows, err := s.db.Query(r.Context(),
		`SELECT r.id, r.visit_at, r.created_at, r.done_at, r.playing_at, r.issuer, r.status, r.type, m.table_id,
		        m.checkpoint_id, m.progress,
		        (SELECT count(*) FROM reserv_member rm WHERE rm.reserv_id = r.id)
		 FROM reserv r LEFT JOIN reserv_mistery_team m ON m.reserv_id = r.id
		 ORDER BY r.id`)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to list reservations")
		return
	}
	defer rows.Close()

	reservations := []Reservation{}
	for rows.Next() {
		var res Reservation
		var memberCount int64
		if err := rows.Scan(&res.ID, &res.VisitAt, &res.CreatedAt, &res.DoneAt, &res.PlayingAt, &res.Issuer, &res.Status, &res.Type, &res.TableID, &res.CheckpointID, &res.Progress, &memberCount); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to list reservations")
			return
		}
		res.MemberCount = &memberCount
		reservations = append(reservations, res)
	}

	writeJSON(w, http.StatusOK, reservations)
}

// scanReservationRow はreservとreserv_mistery_team(typeがmisteryの時のみ値を持つ
// 付帯情報)をJOINして1件取得する。getReservation/updateReservationで共有する。
func (s *server) scanReservationRow(ctx context.Context, id int64) (Reservation, error) {
	var res Reservation
	err := s.db.QueryRow(ctx,
		`SELECT r.id, r.visit_at, r.created_at, r.done_at, r.playing_at, r.issuer, r.status, r.type, m.table_id, m.checkpoint_id, m.progress
		 FROM reserv r LEFT JOIN reserv_mistery_team m ON m.reserv_id = r.id
		 WHERE r.id = $1`, id).
		Scan(&res.ID, &res.VisitAt, &res.CreatedAt, &res.DoneAt, &res.PlayingAt, &res.Issuer, &res.Status, &res.Type, &res.TableID, &res.CheckpointID, &res.Progress)
	return res, err
}

func (s *server) getReservation(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	res, err := s.scanReservationRow(r.Context(), id)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusNotFound, "reservation not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get reservation")
		return
	}

	// メンバーは常にreserv_member+reserv_shooting_memberをJOINして取得する。
	// mistery型メンバーはreserv_shooting_memberの行が無いので、sm.*はNULL
	// (resultは*map[string]int64で受けるのでNULLはnilポインタ=omitemptyで
	// 省略され、shooting型の空オブジェクト'{}'とは区別される)。
	rows, err := s.db.Query(r.Context(),
		`SELECT m.id, m.reserv_id, m.user_id, sm.pod_id, sm.score, sm.result,
		        u.id, u.name, u.icon, s.high_score, s.ranked, s.warhead
		 FROM reserv_member m
		 LEFT JOIN reserv_shooting_member sm ON sm.reserv_member_id = m.id
		 LEFT JOIN users u ON u.id = m.user_id
		 LEFT JOIN user_shooting s ON s.user_id = m.user_id
		 WHERE m.reserv_id = $1
		 ORDER BY m.id`, id)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get members")
		return
	}
	defer rows.Close()

	res.Members = []Member{}
	for rows.Next() {
		var m Member
		var userID *int64
		var userName *string
		var userIcon *int16
		var userHighScore *int64
		var userRanked *bool
		var userWarhead *int16
		if err := rows.Scan(&m.ID, &m.ReservID, &m.UserID, &m.PodID, &m.Score, &m.Result,
			&userID, &userName, &userIcon, &userHighScore, &userRanked, &userWarhead); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to get members")
			return
		}
		if userID != nil {
			// 会場モニターのスコアリザルトでクルーのPodアイコンを出すのでiconも返す。
			m.User = &User{ID: *userID, Name: *userName, Icon: *userIcon, HighScore: *userHighScore, Ranked: *userRanked, Warhead: *userWarhead}
		}
		res.Members = append(res.Members, m)
	}

	writeJSON(w, http.StatusOK, res)
}

func (s *server) updateReservation(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	var in struct {
		VisitAt      *time.Time       `json:"visit_at"`
		Issuer       *string          `json:"issuer"`
		Status       *string          `json:"status"`
		TableID      *int64           `json:"table_id"`
		CheckpointID *int64           `json:"checkpoint_id"`
		Progress     *MisteryProgress `json:"progress"`
		// AdvanceOnly: 謎解きアプリ(geofront)からの自動進捗報告のように、進行を
		// 前に進めることしかしない更新であることを表す。チーム内の複数端末が
		// それぞれ報告しても、遅れた端末が進行を巻き戻さないようにする。
		// 運営(mcc)からの手動編集では付けず、従来どおり送った値をそのまま書く。
		AdvanceOnly bool `json:"advance_only"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid request body")
		return
	}
	if in.Status != nil && !validReservationStatus(*in.Status) {
		writeError(w, r, http.StatusBadRequest, "status must be one of accepted, playing, done, canceled, error")
		return
	}
	if in.CheckpointID != nil && (*in.CheckpointID < 0 || *in.CheckpointID > maxMisteryCheckpoint) {
		writeError(w, r, http.StatusBadRequest, fmt.Sprintf("checkpoint_id must be between 0 and %d", maxMisteryCheckpoint))
		return
	}

	// typeの検証とreserv/reserv_mistery_teamへの書き込みは同一トランザクションで行う。
	// 検証を先に行うことで、type不一致で400を返すケースではreservへの変更も一切
	// 残らないようにする(statusの変更だけ先にコミットされてしまう事故を防ぐ)。
	tx, err := s.db.Begin(r.Context())
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update reservation")
		return
	}
	defer tx.Rollback(r.Context())

	// メトリクス(metrics.go)用に、更新前の状態(created_at/playing_at/チェックポイント等)も
	// ここで読む。reserv_mistery_teamへの書き込みはすべてこのreserv行のロックの
	// 下で行われるので、ロックを取ったあとに読めば更新前の値が確定する。
	// now()はトランザクション開始時刻で、後段のdone_at/playing_at/checkpoint_atと同じ値になる。
	var reservType, currentStatus string
	var currentVisitAt time.Time
	obs := reservationUpdateObs{id: id, advanceOnly: in.AdvanceOnly}
	err = tx.QueryRow(r.Context(),
		`SELECT type, status, visit_at, created_at, playing_at, now()
		 FROM reserv WHERE id = $1 FOR UPDATE`, id).
		Scan(&reservType, &currentStatus, &currentVisitAt, &obs.createdAt, &obs.playingAt, &obs.now)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusNotFound, "reservation not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update reservation")
		return
	}
	// reserv_mistery_teamはロックを取ってから別の文で読む。同じ文でJOINして読むと、
	// ロック待ちのあいだに先行トランザクションがコミットした値がREAD COMMITTEDでも
	// 見えない(ロック対象のreserv行だけが読み直される)ため、同時に届いた報告の
	// hints_usedの和集合やメトリクスの更新前の値が古いものになる。
	err = tx.QueryRow(r.Context(),
		`SELECT table_id, checkpoint_id, checkpoint_at, progress
		 FROM reserv_mistery_team WHERE reserv_id = $1`, id).
		Scan(&obs.fromTableID, &obs.fromCheckpoint, &obs.checkpointAt, &obs.fromProgress)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusInternalServerError, "failed to update reservation")
		return
	}

	if (in.TableID != nil || in.CheckpointID != nil || in.Progress != nil) && reservType != "mistery" {
		writeError(w, r, http.StatusBadRequest, "table_id/checkpoint_id/progress can only be set on a mistery reservation")
		return
	}

	// ヒントの使用は前進のみの報告どうしで和集合をとる(後着の端末が先着の端末で
	// 開いたヒントを消さないように)。運営の手動更新ではそのまま書く。
	// 進捗(checkpoint_id)が遅れている端末からの報告でprogress自体は採用しない場合も、
	// その端末で開いたヒントは残す(staleHints、下のUPSERTで既存のprogressへ書き戻す)。
	// 運営がmccでcheckpoint_idだけ先に設定していてprogressがまだ無い場合は、
	// hints_usedだけのprogressを作る(他の項目はゼロ値として読まれる)。
	var staleHints []string
	if in.AdvanceOnly && in.Progress != nil {
		if obs.fromProgress != nil {
			in.Progress.HintsUsed = mergeHintsUsed(obs.fromProgress.HintsUsed, in.Progress.HintsUsed)
		}
		staleHints = in.Progress.HintsUsed
		if staleHints == nil {
			staleHints = []string{}
		}
	}

	// 前進のみの報告では、statusを後退させたり終端状態(canceled/error/done)から
	// 引き戻したりしない。前に進まない報告はstatusの指定が無かったものとして扱う。
	if in.AdvanceOnly && in.Status != nil &&
		reservationStatusRank(*in.Status) <= reservationStatusRank(currentStatus) {
		in.Status = nil
	}

	// 時間を移動した、またはキャンセル/エラーから復帰して改めてその枠を占有する
	// 場合だけ容量を再チェックする(時間も状態もそのままの更新は既に数えられている
	// ので対象外)。
	finalVisitAt := currentVisitAt
	if in.VisitAt != nil {
		finalVisitAt = *in.VisitAt
	}
	finalStatus := currentStatus
	if in.Status != nil {
		finalStatus = *in.Status
	}
	wasCounted := currentStatus != "canceled" && currentStatus != "error"
	willBeCounted := finalStatus != "canceled" && finalStatus != "error"
	if willBeCounted && (in.VisitAt != nil || !wasCounted) {
		if err := checkReservationSlotCapacity(r.Context(), tx, reservType, finalVisitAt, id); err != nil {
			if errors.Is(err, errReservationSlotFull) {
				recordSlotFull(r.Context(), reservType, "update")
				writeError(w, r, http.StatusConflict, "no room left in this slot")
			} else {
				writeError(w, r, http.StatusInternalServerError, "failed to update reservation")
			}
			return
		}
	}

	// ゲーム終了の区切りはstatus=doneへの更新で表現される。この時点でチーム全員の
	// score/resultが揃っている前提でミッションを判定する(行ごとの結果を送る
	// updateAttendeeの時点ではチーム合計がまだ揃わないため、ここでまとめて行う)。
	if in.Status != nil && *in.Status == "done" && reservType == "shooting" {
		summary, err := judgeMissions(r.Context(), tx, id)
		if err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to update reservation")
			return
		}
		// done→doneの再報告ではミッション判定はやり直すが、1ゲームとして数えるのは
		// 初めてdoneになったときだけにする。
		if currentStatus != "done" {
			obs.shooting = &summary
		}
	}

	obs.reservType = reservType
	obs.visitAt = finalVisitAt
	obs.fromStatus = currentStatus
	obs.toStatus = finalStatus
	// 開始時のチーム人数(受付が作ったクルー枠数と、そのうちユーザーが割り当て済みの数)。
	if finalStatus == "playing" && currentStatus != "playing" && obs.playingAt == nil {
		if err := tx.QueryRow(r.Context(),
			`SELECT count(*), count(user_id) FROM reserv_member WHERE reserv_id = $1`, id).
			Scan(&obs.teamSize, &obs.teamAssigned); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to update reservation")
			return
		}
	}

	// done_at: statusがdoneになった瞬間だけ記録し、done以外に変わったら消す
	// (statusが変わらない更新ではdone_atもそのまま)。会場モニターが完了順で
	// グループを選ぶための実際の完了時刻で、visit_at(予定時刻)とは別物。
	// playing_at: 初めてplayingになった時刻。acceptedへ戻したら消し、それ以外
	// (done/canceled等)では残す(開始→完了のプレイ時間を測るため)。
	if _, err := tx.Exec(r.Context(),
		`UPDATE reserv SET
		   visit_at = COALESCE($1, visit_at),
		   issuer = COALESCE($2, issuer),
		   status = COALESCE($3, status),
		   done_at = CASE
		     WHEN $3::text IS NULL THEN done_at
		     WHEN $3 = 'done' THEN COALESCE(done_at, now())
		     ELSE NULL
		   END,
		   playing_at = CASE
		     WHEN $3::text IS NULL THEN playing_at
		     WHEN $3 = 'playing' THEN COALESCE(playing_at, now())
		     WHEN $3 = 'accepted' THEN NULL
		     ELSE playing_at
		   END
		 WHERE id = $4`,
		in.VisitAt, in.Issuer, in.Status, id); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update reservation")
		return
	}

	// reserv_mistery_teamはreservと1:1の付帯情報で、作成時には行を作らない
	// (typeがmisteryでも空のテーブル/チェックポイントで行を持たせる必要はないため)。
	// ここで初めてtable_id/checkpoint_id/progressが来た時にUPSERTする。
	if in.TableID != nil || in.CheckpointID != nil || in.Progress != nil {
		// 前進のみ($4)の場合、checkpoint_idは今より大きい値が来たときだけ進める
		// (GREATESTはNULLを無視するので、初回や未指定は既存/新規の非NULL側を採る)。
		// progressも同じ基準(advance_only時はcheckpoint_idが既存以上のときだけ
		// 上書き)で前進のみにする。チーム内の複数端末がほぼ同時にそれぞれの
		// foundを報告すると、片方のfoundが一時的に欠けることがあるが、各端末が
		// 定期ポーリングで互いのfoundを取り込んで再報告するため数秒で自己修復する。
		// 月曜にS508を入れたとき(foundへS508が加わる)のように、checkpoint_idが
		// 変わらないまま中身だけ変わる更新もあり、checkpoint_idが並ぶ2台が前後して
		// 報告すると後着が先着の分を一時的に欠かすことがあるが、各端末のポーリングで
		// 取り込み直されるので、foundと同じく一時的な食い違いとして許容する。
		// (ponytail: ここでJSONBの配列・フィールドをマージする実装はしない。
		// upgrade path: 本当に欠落/巻き戻りが問題になるならSQL側でfound配列や
		// フィールド単位でマージする)。
		// 運営の手動更新($4=false)では両方とも送った値をそのまま書く。
		if err := tx.QueryRow(r.Context(), `
			INSERT INTO reserv_mistery_team (reserv_id, table_id, checkpoint_id, progress)
			VALUES ($1, $2, $3, $5)
			ON CONFLICT (reserv_id) DO UPDATE SET
			  table_id = COALESCE(EXCLUDED.table_id, reserv_mistery_team.table_id),
			  checkpoint_id = COALESCE(
			    CASE WHEN $4 THEN GREATEST(reserv_mistery_team.checkpoint_id, EXCLUDED.checkpoint_id)
			         ELSE EXCLUDED.checkpoint_id END,
			    reserv_mistery_team.checkpoint_id),
			  progress = CASE
			    WHEN EXCLUDED.progress IS NULL THEN reserv_mistery_team.progress
			    WHEN NOT $4 THEN EXCLUDED.progress
			    WHEN EXCLUDED.checkpoint_id IS NOT NULL
			         AND (reserv_mistery_team.checkpoint_id IS NULL
			              OR EXCLUDED.checkpoint_id >= reserv_mistery_team.checkpoint_id)
			      THEN EXCLUDED.progress
			    WHEN $6::text[] IS NOT NULL
			      THEN jsonb_set(COALESCE(reserv_mistery_team.progress, '{}'::jsonb), '{hints_used}', to_jsonb($6::text[]))
			    ELSE reserv_mistery_team.progress
			  END
			RETURNING table_id, checkpoint_id, progress
			`, id, in.TableID, in.CheckpointID, in.AdvanceOnly, in.Progress, staleHints).
			Scan(&obs.toTableID, &obs.toCheckpoint, &obs.toProgress); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to update reservation")
			return
		}

		// checkpoint_at: チェックポイントが変わったときだけ、その時刻を記録する
		// (チェックポイントごとの滞在時間を測るため)。
		if optInt(obs.toCheckpoint) != optInt(obs.fromCheckpoint) {
			if _, err := tx.Exec(r.Context(),
				`UPDATE reserv_mistery_team SET checkpoint_at = now() WHERE reserv_id = $1`, id); err != nil {
				writeError(w, r, http.StatusInternalServerError, "failed to update reservation")
				return
			}
		}
	} else {
		obs.toTableID, obs.toCheckpoint = obs.fromTableID, obs.fromCheckpoint
	}

	if err := tx.Commit(r.Context()); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update reservation")
		return
	}
	recordReservationUpdate(r.Context(), obs)

	res, err := s.scanReservationRow(r.Context(), id)
	if err != nil {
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

	var reservType, status string
	err := s.db.QueryRow(r.Context(), `DELETE FROM reserv WHERE id = $1 RETURNING type, status`, id).Scan(&reservType, &status)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusNotFound, "reservation not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to delete reservation")
		return
	}
	recordReservationDeleted(r.Context(), id, reservType, status)

	w.WriteHeader(http.StatusNoContent)
}

// getUserReservation はユーザーがクルーとして入っているチーム(予約)を、
// GET /api/reservations/{id} と同じ形で返す。キャンセルされたチームは対象外。
// クエリパラメータtype(mistery/shooting)を指定すると、そのアトラクションの
// 予約のみに絞る(同じユーザーがmistery/shooting両方の予約に入っている場合、
// 呼び出し元が期待するアトラクションと違う予約が返るのを防ぐ)。
// 複数のチームに入っている場合は、これから来る(または来場中の)チームのうち
// 一番早いもの、なければ直近のものを選ぶ。
func (s *server) getUserReservation(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r, "id")
	if !ok {
		return
	}

	reservationType := r.URL.Query().Get("type")
	if reservationType != "" && !validReservationType(reservationType) {
		writeError(w, r, http.StatusBadRequest, "type must be one of mistery, shooting")
		return
	}

	var reservID int64
	err := s.db.QueryRow(r.Context(),
		`SELECT r.id FROM reserv r
		 JOIN reserv_member m ON m.reserv_id = r.id
		 WHERE m.user_id = $1 AND r.status != 'canceled'
		       AND ($2 = '' OR r.type = $2)
		 ORDER BY (r.visit_at < now() - interval '2 hours'),
		          CASE WHEN r.visit_at >= now() - interval '2 hours' THEN r.visit_at END ASC,
		          r.visit_at DESC
		 LIMIT 1`, id, reservationType).Scan(&reservID)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, r, http.StatusNotFound, "reservation not found")
		return
	} else if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to get reservation")
		return
	}

	r.SetPathValue("id", strconv.FormatInt(reservID, 10))
	s.getReservation(w, r)
}
