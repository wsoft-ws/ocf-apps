package main

import (
	"context"
	"errors"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"
)

// ミッションIDはgeofront側 data/pod.ts の MISSIONS 配列の並び順(1-indexed)と対応する。
const (
	missionRookie    = 1
	missionSniper    = 2
	missionAsteroid  = 3
	missionElemental = 4
	missionTeam      = 5
)

const (
	missionRookieScore       = 10_000
	missionSniperAccuracyPct = 90
	missionTeamScore         = 200_000
)

// エレメンタリオ5種(色)のresultキー名。ocf-unityのEnemy.EffectId(1〜5、
// Assets/_project/Prefabs/Enemies/エレメンタリオ配下の5プレハブと対応)を元にした
// 名前で、1=赤→Heavy、2=緑→Spread、3=青→Linear、4=黄→Magnetic、5=紫→スコア倍率。
// 2026-10-30時点、ocf-unity側にRecordShotHitの呼び出し元がまだ無く、このキーは
// resultに含まれないため、elementalミッションは実質まだ成立しない(Unity側の
// 配線待ち)。
var elementarioKinds = []string{
	"elementario_red",
	"elementario_green",
	"elementario_blue",
	"elementario_yellow",
	"elementario_purple",
}

// judgeMissions はshooting型予約がdoneになったタイミングで呼ぶ。チーム全員分の
// score/resultが揃っている前提でミッション成否を判定し、新たに成功したミッションを
// user_shooting.achievement_idsに追記する(呼び出し元のトランザクション内で実行)。
// 同じタイミングで、今回のscoreをhigh_score/daily_high_scoreにも反映する
// (updateAttendeeの時点ではreserv_shooting_member.scoreにしか入らず、ユーザーの
// ハイスコア・ランキングには出ないままだったため)。
// Podを割り当てられなかった(=実際にプレイしていない)メンバーはscore/resultが
// 初期値のまま残るだけなので、pod_id IS NOT NULLで対象から除く
// (apps/shuttle/Session/SessionManager.csもPodを持つattendeeだけに結果を送る)。
// 戻り値はメトリクス(metrics.go)用の1ゲーム分の集計。
func judgeMissions(ctx context.Context, tx pgx.Tx, reservID int64) (shootingSummary, error) {
	var summary shootingSummary
	rows, err := tx.Query(ctx,
		`SELECT m.user_id, sm.pod_id, sm.score, sm.result, s.achievement_ids
		 FROM reserv_member m
		 JOIN reserv_shooting_member sm ON sm.reserv_member_id = m.id
		 LEFT JOIN user_shooting s ON s.user_id = m.user_id
		 WHERE m.reserv_id = $1 AND sm.pod_id IS NOT NULL`, reservID)
	if err != nil {
		return summary, err
	}

	type member struct {
		userID      *int64
		podID       *int64
		score       int64
		result      map[string]int64
		achievedIDs []int64 // 今回の判定前に達成済みだったミッション
	}
	var members []member
	var teamScore int64
	for rows.Next() {
		var m member
		if err := rows.Scan(&m.userID, &m.podID, &m.score, &m.result, &m.achievedIDs); err != nil {
			rows.Close()
			return summary, err
		}
		teamScore += m.score
		members = append(members, m)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return summary, err
	}

	summary.teamScore = teamScore
	for _, m := range members {
		player := shootingPlayerSummary{podID: m.podID, score: m.score, result: m.result, firstTime: map[int64]bool{}}
		earned := earnedMissions(m.score, m.result, teamScore)
		player.earned = earned
		for _, id := range earned {
			player.firstTime[id] = m.userID != nil && !slices.Contains(m.achievedIDs, id)
		}
		summary.players = append(summary.players, player)

		if m.userID == nil {
			continue
		}

		if err := applyUserScore(ctx, tx, *m.userID, m.score, nil); err != nil {
			return summary, err
		}

		if err := addAchievements(ctx, tx, *m.userID, earned); err != nil {
			return summary, err
		}
	}
	return summary, nil
}

// applyUserScore は1プレイ分のscoreをユーザーのhigh_score/daily_high_scoreに反映する。
// high_scoreは歴代ベストなのでGREATEST。daily_high_scoreはusers.goのupdateUserと同じ
// ロジック(日付が今日でなければ今回のscoreで始める)。playedAtはプレイが終わった時刻で、
// nilなら今(トランザクション開始時刻)。今日(JST)以外に終わったプレイは、今日の
// ベストを書き換えないようdaily_high_scoreには反映しない。
func applyUserScore(ctx context.Context, tx pgx.Tx, userID, score int64, playedAt *time.Time) error {
	_, err := tx.Exec(ctx,
		`WITH p AS (
		   SELECT (COALESCE($3::timestamptz, now()) AT TIME ZONE 'Asia/Tokyo')::date AS played_on,
		          (now() AT TIME ZONE 'Asia/Tokyo')::date AS today
		 )
		 UPDATE user_shooting SET
		   high_score = GREATEST(high_score, $1),
		   daily_high_score = CASE
		     WHEN p.played_on != p.today THEN daily_high_score
		     WHEN daily_score_date IS DISTINCT FROM p.today THEN $1
		     ELSE GREATEST(daily_high_score, $1)
		   END,
		   daily_score_date = CASE WHEN p.played_on != p.today THEN daily_score_date ELSE p.today END
		 FROM p
		 WHERE user_id = $2`, score, userID, playedAt)
	return err
}

// addAchievements は達成したミッションをuser_shooting.achievement_idsに重複なく追記する。
func addAchievements(ctx context.Context, tx pgx.Tx, userID int64, earned []int64) error {
	if len(earned) == 0 {
		return nil
	}
	_, err := tx.Exec(ctx,
		`UPDATE user_shooting SET achievement_ids = (
		   SELECT array_agg(DISTINCT e ORDER BY e) FROM unnest(achievement_ids || $1::bigint[]) e
		 ) WHERE user_id = $2`, earned, userID)
	return err
}

// applyLateResult は、終了済み(done)のshooting予約のクルーに後からユーザーが紐付け
// られたとき(求人票のQRをゲーム後に読んだ等)に、そのクルーのプレイ結果をユーザーへ
// 反映する。judgeMissionsはdoneになった瞬間にしか動かず、その時点でuser_idが無い
// クルーのスコアはどのユーザーにも入らないまま(ランキングで0のまま)になるため。
// 予約がdoneでない、またはPodを割り当てられていない(プレイしていない)クルーでは
// 何もしない(done時にjudgeMissionsが反映する)。同じユーザーの再送でも結果は変わらない。
func applyLateResult(ctx context.Context, tx pgx.Tx, memberID, userID int64) error {
	var reservID, score int64
	var result map[string]int64
	var doneAt *time.Time
	err := tx.QueryRow(ctx,
		`SELECT r.id, sm.score, sm.result, COALESCE(r.done_at, r.visit_at)
		 FROM reserv_member m
		 JOIN reserv r ON r.id = m.reserv_id
		 JOIN reserv_shooting_member sm ON sm.reserv_member_id = m.id
		 WHERE m.id = $1 AND r.type = 'shooting' AND r.status = 'done' AND sm.pod_id IS NOT NULL`,
		memberID).Scan(&reservID, &score, &result, &doneAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	} else if err != nil {
		return err
	}

	var teamScore int64
	if err := tx.QueryRow(ctx,
		`SELECT COALESCE(sum(sm.score), 0)::bigint FROM reserv_shooting_member sm
		 WHERE sm.reserv_id = $1 AND sm.pod_id IS NOT NULL`, reservID).Scan(&teamScore); err != nil {
		return err
	}

	if err := applyUserScore(ctx, tx, userID, score, doneAt); err != nil {
		return err
	}
	return addAchievements(ctx, tx, userID, earnedMissions(score, result, teamScore))
}

// earnedMissions は1人分のscore/resultとチーム合計から、今回成立したミッションを返す。
func earnedMissions(score int64, result map[string]int64, teamScore int64) []int64 {
	var earned []int64
	if score >= missionRookieScore {
		earned = append(earned, missionRookie)
	}
	if result["asteroid"] == 0 {
		earned = append(earned, missionAsteroid)
	}
	// 命中率 = shotsHit/shotsFired。整数のまま比較してfloatの誤差を避ける。
	// 1発も撃っていなければ命中率は定義できないので不成立とする。
	if fired := result["shotsFired"]; fired > 0 && result["shotsHit"]*100 >= fired*missionSniperAccuracyPct {
		earned = append(earned, missionSniper)
	}
	if teamScore >= missionTeamScore {
		earned = append(earned, missionTeam)
	}
	if hasAllElementario(result) {
		earned = append(earned, missionElemental)
	}
	return earned
}

func hasAllElementario(result map[string]int64) bool {
	for _, kind := range elementarioKinds {
		if result[kind] <= 0 {
			return false
		}
	}
	return true
}
