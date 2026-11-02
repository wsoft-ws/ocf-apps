package main

import (
	"context"
	"log"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/metric"
	"go.opentelemetry.io/otel/trace"
)

// アトラクション運営のドメインメトリクス。HTTPリクエスト単位の汎用メトリクス
// (http.server.*)はotelhttp、DBクエリ/コネクションプールはotelpgxが出すので、
// ここでは「予約が受付→プレイ中→完了と進んだ」「謎解きのチェックポイントを進めた」
// 「シューティングのスコア」のような業務上の出来事だけを扱う。
//
// 記録はいずれもトランザクションのコミット後に行う(ロールバックされた変更を
// 数えないため)。同じ出来事はリクエストのスパン(otelhttpのスパン)にもイベントとして
// 付けるので、トレースからも個々のチーム/予約の遷移を追える。
//
// 属性名はすべて"ocf."で始める。値の種類が少ないもの(type/status/checkpoint/
// ミッション名/デブリ名/pod_id/table_id/resultのキー)だけを属性にし、予約IDや
// ユーザーIDのような高カーディナリティな値はメトリクスに載せずスパン側にだけ付ける。

const meterName = "mantle"

var (
	attrType          = attribute.Key("ocf.reservation.type")
	attrStatus        = attribute.Key("ocf.reservation.status")
	attrFromStatus    = attribute.Key("ocf.reservation.status.from")
	attrToStatus      = attribute.Key("ocf.reservation.status.to")
	attrAdvanceOnly   = attribute.Key("ocf.update.advance_only")
	attrTiming        = attribute.Key("ocf.reservation.timing")
	attrReservationID = attribute.Key("ocf.reservation.id")
	attrCheckpoint    = attribute.Key("ocf.mistery.checkpoint")
	attrFromCP        = attribute.Key("ocf.mistery.checkpoint.from")
	attrToCP          = attribute.Key("ocf.mistery.checkpoint.to")
	attrTableID       = attribute.Key("ocf.mistery.table_id")
	attrRoom          = attribute.Key("ocf.mistery.room")
	attrSelfRegister  = attribute.Key("ocf.attendee.self_registered")
	attrClaimedSlot   = attribute.Key("ocf.attendee.claimed_slot")
	attrField         = attribute.Key("ocf.field")
	attrPodID         = attribute.Key("ocf.shooting.pod_id")
	attrResultKey     = attribute.Key("ocf.shooting.result.key")
	attrMission       = attribute.Key("ocf.shooting.mission")
	attrFirstTime     = attribute.Key("ocf.shooting.mission.first_time")
	attrDebris        = attribute.Key("ocf.shooting.debris")
	attrFriendSource  = attribute.Key("ocf.friend.source")
	attrRanked        = attribute.Key("ocf.user.ranked")
	attrContinuous    = attribute.Key("ocf.attraction.continuous_operation")
	attrOperation     = attribute.Key("ocf.operation")
	attrScope         = attribute.Key("ocf.scope")
)

// checkpointNone はreserv_mistery_teamの行がまだ無い/checkpoint_idが未設定の状態を
// 属性上で表す値(チェックポイント自体は0以上)。
const checkpointNone = -1

// 秒単位の所要時間用バケット。待ち時間(受付→開始)は事前予約だと数日になるので
// 1日まで用意する。謎解き1チェックポイントは数十秒〜数十分、プレイ全体は数十分〜1時間程度。
var durationBuckets = []float64{
	5, 10, 30, 60, 120, 180, 300, 450, 600, 900, 1200, 1800, 2400, 3600,
	5400, 7200, 10800, 14400, 21600, 43200, 86400,
}

var (
	scoreBuckets    = []float64{0, 1000, 2500, 5000, 7500, 10000, 15000, 20000, 30000, 50000, 75000, 100000, 150000, 200000, 300000, 500000}
	ratioBuckets    = []float64{0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 1}
	teamSizeBuckets = []float64{0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12}
)

type ocfMetrics struct {
	reservationCreated  metric.Int64Counter
	reservationDeleted  metric.Int64Counter
	reservationSlotFull metric.Int64Counter
	statusTransitions   metric.Int64Counter
	waitDuration        metric.Float64Histogram
	startOffset         metric.Float64Histogram
	playDuration        metric.Float64Histogram
	totalDuration       metric.Float64Histogram
	teamSize            metric.Int64Histogram

	attendeeAdded   metric.Int64Counter
	attendeeUpdated metric.Int64Counter
	attendeeRemoved metric.Int64Counter
	podAssigned     metric.Int64Counter

	checkpointTransitions metric.Int64Counter
	checkpointReached     metric.Int64Counter
	checkpointDuration    metric.Float64Histogram
	tableAssigned         metric.Int64Counter
	roomFound             metric.Int64Counter
	misteryCleared        metric.Int64Counter
	misteryClearDuration  metric.Float64Histogram

	shootingPlayers     metric.Int64Histogram
	shootingScore       metric.Int64Histogram
	shootingTeamScore   metric.Int64Histogram
	shootingAccuracy    metric.Float64Histogram
	shootingResult      metric.Int64Counter
	missionAchieved     metric.Int64Counter
	debrisCollected     metric.Int64Counter
	collectionCompleted metric.Int64Counter
	collectionOverride  metric.Int64Counter

	userCreated            metric.Int64Counter
	userUpdated            metric.Int64Counter
	friendAdded            metric.Int64Counter
	attractionSettingWrite metric.Int64Counter
}

var ocfm = newOCFMetrics(otel.Meter(meterName))

// newOCFMetrics は計器を作る。作成エラーは名前/単位の書式違反のときだけ起き、
// その場合も戻り値はno-opの計器なので、ログだけ残して処理は止めない。
func newOCFMetrics(m metric.Meter) *ocfMetrics {
	var errs []error
	counter := func(name, desc, unit string) metric.Int64Counter {
		c, err := m.Int64Counter(name, metric.WithDescription(desc), metric.WithUnit(unit))
		if err != nil {
			errs = append(errs, err)
		}
		return c
	}
	seconds := func(name, desc string) metric.Float64Histogram {
		h, err := m.Float64Histogram(name, metric.WithDescription(desc), metric.WithUnit("s"),
			metric.WithExplicitBucketBoundaries(durationBuckets...))
		if err != nil {
			errs = append(errs, err)
		}
		return h
	}
	intHist := func(name, desc, unit string, buckets []float64) metric.Int64Histogram {
		h, err := m.Int64Histogram(name, metric.WithDescription(desc), metric.WithUnit(unit),
			metric.WithExplicitBucketBoundaries(buckets...))
		if err != nil {
			errs = append(errs, err)
		}
		return h
	}

	accuracy, err := m.Float64Histogram("ocf.shooting.accuracy",
		metric.WithDescription("Per-player hit ratio (shotsHit/shotsFired) of a finished shooting game"),
		metric.WithUnit("1"), metric.WithExplicitBucketBoundaries(ratioBuckets...))
	if err != nil {
		errs = append(errs, err)
	}

	om := &ocfMetrics{
		reservationCreated:  counter("ocf.reservation.created", "Reservations registered at the reception (status=accepted)", "{reservation}"),
		reservationDeleted:  counter("ocf.reservation.deleted", "Reservations deleted, by the status they had", "{reservation}"),
		reservationSlotFull: counter("ocf.reservation.slot_full", "Reservation create/move attempts rejected because the time slot was full", "{attempt}"),
		statusTransitions:   counter("ocf.reservation.status.transitions", "Reservation status changes (accepted/playing/done/canceled/error)", "{transition}"),
		waitDuration:        seconds("ocf.reservation.wait.duration", "Time from reception (created_at, status=accepted) until the game started (status=playing)"),
		startOffset:         seconds("ocf.reservation.start.offset", "Absolute difference between the scheduled visit_at and the actual start; ocf.reservation.timing tells early or late"),
		playDuration:        seconds("ocf.reservation.play.duration", "Time from start (status=playing) until finish (status=done)"),
		totalDuration:       seconds("ocf.reservation.total.duration", "Time from reception (created_at) until finish (status=done)"),
		teamSize:            intHist("ocf.reservation.team.size", "Number of crew slots in the team when the game started", "{member}", teamSizeBuckets),

		attendeeAdded:   counter("ocf.attendee.added", "Crew slots added to a team", "{attendee}"),
		attendeeUpdated: counter("ocf.attendee.updated", "Crew updates, by updated field (user/pod/score/result)", "{update}"),
		attendeeRemoved: counter("ocf.attendee.removed", "Crew slots removed from a team", "{attendee}"),
		podAssigned:     counter("ocf.shooting.pod.assigned", "Pods assigned to shooting crew, by pod", "{assignment}"),

		checkpointTransitions: counter("ocf.mistery.checkpoint.transitions", "Mystery checkpoint changes (from -> to; -1 = none yet)", "{transition}"),
		checkpointReached:     counter("ocf.mistery.checkpoint.reached", "Mystery checkpoints reached for the first time by a team (each skipped intermediate checkpoint counts too, usable as a funnel)", "{team}"),
		checkpointDuration:    seconds("ocf.mistery.checkpoint.duration", "Time a mystery team spent at a checkpoint before moving on"),
		tableAssigned:         counter("ocf.mistery.table.assigned", "Mystery teams assigned to a table", "{assignment}"),
		roomFound:             counter("ocf.mistery.room.found", "Rooms newly found by a mystery team (stage 1, including the S508 trap)", "{room}"),
		misteryCleared:        counter("ocf.mistery.cleared", "Mystery teams that cleared the game", "{team}"),
		misteryClearDuration:  seconds("ocf.mistery.clear.duration", "Mystery play time measured by the client (progress.started_at -> cleared_at)"),

		shootingPlayers:     intHist("ocf.shooting.players", "Players with a pod in a finished shooting game", "{player}", teamSizeBuckets),
		shootingScore:       intHist("ocf.shooting.score", "Per-player score of a finished shooting game", "{point}", scoreBuckets),
		shootingTeamScore:   intHist("ocf.shooting.team.score", "Team total score of a finished shooting game", "{point}", scoreBuckets),
		shootingAccuracy:    accuracy,
		shootingResult:      counter("ocf.shooting.result", "Sum of per-player result counters (shots, hits, debris, asteroid, ...) of finished games, by key", "1"),
		missionAchieved:     counter("ocf.shooting.mission.achieved", "Shooting missions achieved in a finished game", "{mission}"),
		debrisCollected:     counter("ocf.shooting.debris.collected", "Collection debris newly collected by a user", "{debris}"),
		collectionCompleted: counter("ocf.shooting.collection.completed", "Users who completed the debris collection", "{user}"),
		collectionOverride:  counter("ocf.shooting.collection.overridden", "Debris collections overwritten by staff (mcc)", "{update}"),

		userCreated:            counter("ocf.user.created", "Users created", "{user}"),
		userUpdated:            counter("ocf.user.updated", "User updates, by updated field", "{update}"),
		friendAdded:            counter("ocf.friend.added", "Friend relations added (source=code: by friend code, team: same team)", "{relation}"),
		attractionSettingWrite: counter("ocf.attraction.setting.updated", "Attraction setting updates", "{update}"),
	}
	for _, err := range errs {
		log.Printf("otel: create instrument: %v", err)
	}
	return om
}

// spanEvent はリクエストのスパン(otelhttp)にイベントを付ける。スパンが無ければ
// (テスト等)no-opのスパンなので何も起きない。
func spanEvent(ctx context.Context, name string, attrs ...attribute.KeyValue) {
	trace.SpanFromContext(ctx).AddEvent(name, trace.WithAttributes(attrs...))
}

// spanReservation はリクエストのスパンに、どの予約に対する操作かを付ける。
func spanReservation(ctx context.Context, id int64, reservType string) {
	attrs := []attribute.KeyValue{attrReservationID.Int64(id)}
	if reservType != "" {
		attrs = append(attrs, attrType.String(reservType))
	}
	trace.SpanFromContext(ctx).SetAttributes(attrs...)
}

func secondsBetween(from, to time.Time) float64 {
	return to.Sub(from).Seconds()
}

func addOpt(attrs ...attribute.KeyValue) metric.AddOption {
	return metric.WithAttributes(attrs...)
}

func recOpt(attrs ...attribute.KeyValue) metric.RecordOption {
	return metric.WithAttributes(attrs...)
}

// --- 予約 ---

func recordReservationCreated(ctx context.Context, res Reservation) {
	spanReservation(ctx, res.ID, res.Type)
	ocfm.reservationCreated.Add(ctx, 1, addOpt(attrType.String(res.Type)))
	spanEvent(ctx, "ocf.reservation.created",
		attrReservationID.Int64(res.ID), attrType.String(res.Type),
		attribute.String("ocf.reservation.visit_at", res.VisitAt.Format(time.RFC3339)))
}

func recordSlotFull(ctx context.Context, reservType, operation string) {
	ocfm.reservationSlotFull.Add(ctx, 1, addOpt(attrType.String(reservType), attrOperation.String(operation)))
	spanEvent(ctx, "ocf.reservation.slot_full", attrType.String(reservType), attrOperation.String(operation))
}

func recordReservationDeleted(ctx context.Context, id int64, reservType, status string) {
	spanReservation(ctx, id, reservType)
	ocfm.reservationDeleted.Add(ctx, 1, addOpt(attrType.String(reservType), attrStatus.String(status)))
	spanEvent(ctx, "ocf.reservation.deleted", attrReservationID.Int64(id), attrType.String(reservType), attrStatus.String(status))
}

// reservationUpdateObs はupdateReservationの1回分について、更新前後の状態を集めた
// もの。コミット後にrecordReservationUpdateへ渡してまとめて記録する。
type reservationUpdateObs struct {
	id          int64
	reservType  string
	advanceOnly bool
	now         time.Time // トランザクション内のnow()(done_at等と同じ時刻)
	createdAt   time.Time
	visitAt     time.Time

	fromStatus, toStatus string
	playingAt            *time.Time // 更新前のplaying_at
	teamSize             int64      // playingになったときのクルー枠数
	teamAssigned         int64      // そのうちユーザーが割り当て済みの数

	// 謎解き
	fromCheckpoint, toCheckpoint *int64
	checkpointAt                 *time.Time // 更新前のチェックポイントに入った時刻
	fromProgress, toProgress     *MisteryProgress
	fromTableID, toTableID       *int64

	// シューティング(doneになったときだけ)
	shooting *shootingSummary
}

func optInt(p *int64) int64 {
	if p == nil {
		return checkpointNone
	}
	return *p
}

func recordReservationUpdate(ctx context.Context, o reservationUpdateObs) {
	spanReservation(ctx, o.id, o.reservType)
	typeAttr := attrType.String(o.reservType)

	if o.fromStatus != o.toStatus {
		ocfm.statusTransitions.Add(ctx, 1, addOpt(typeAttr,
			attrFromStatus.String(o.fromStatus), attrToStatus.String(o.toStatus), attrAdvanceOnly.Bool(o.advanceOnly)))
		eventAttrs := []attribute.KeyValue{
			attrReservationID.Int64(o.id), typeAttr,
			attrFromStatus.String(o.fromStatus), attrToStatus.String(o.toStatus), attrAdvanceOnly.Bool(o.advanceOnly),
		}

		// 受付→開始。playing_atが既にある(done→playingへの手動差し戻し等)ときは
		// 2回目の開始なので待ち時間には数えない。
		if o.toStatus == "playing" && o.playingAt == nil {
			wait := secondsBetween(o.createdAt, o.now)
			ocfm.waitDuration.Record(ctx, wait, recOpt(typeAttr))

			offset := secondsBetween(o.visitAt, o.now)
			timing := "late"
			if offset < 0 {
				timing, offset = "early", -offset
			}
			ocfm.startOffset.Record(ctx, offset, recOpt(typeAttr, attrTiming.String(timing)))
			ocfm.teamSize.Record(ctx, o.teamSize, recOpt(typeAttr))

			eventAttrs = append(eventAttrs,
				attribute.Float64("ocf.reservation.wait.seconds", wait),
				attribute.Float64("ocf.reservation.start.offset.seconds", secondsBetween(o.visitAt, o.now)),
				attribute.Int64("ocf.reservation.team.size", o.teamSize),
				attribute.Int64("ocf.reservation.team.assigned", o.teamAssigned))
		}

		if o.toStatus == "done" {
			total := secondsBetween(o.createdAt, o.now)
			ocfm.totalDuration.Record(ctx, total, recOpt(typeAttr))
			eventAttrs = append(eventAttrs, attribute.Float64("ocf.reservation.total.seconds", total))
			if o.playingAt != nil {
				play := secondsBetween(*o.playingAt, o.now)
				ocfm.playDuration.Record(ctx, play, recOpt(typeAttr))
				eventAttrs = append(eventAttrs, attribute.Float64("ocf.reservation.play.seconds", play))
			}
		}
		spanEvent(ctx, "ocf.reservation.status_changed", eventAttrs...)
	}

	if o.reservType == "mistery" {
		recordMisteryUpdate(ctx, o)
	}
	if o.shooting != nil {
		recordShootingFinished(ctx, o.id, *o.shooting)
	}
}

func recordMisteryUpdate(ctx context.Context, o reservationUpdateObs) {
	if o.toTableID != nil && optInt(o.fromTableID) != *o.toTableID {
		ocfm.tableAssigned.Add(ctx, 1, addOpt(attrTableID.Int64(*o.toTableID)))
		spanEvent(ctx, "ocf.mistery.table_assigned", attrReservationID.Int64(o.id), attrTableID.Int64(*o.toTableID))
	}

	from, to := optInt(o.fromCheckpoint), optInt(o.toCheckpoint)
	if from != to {
		ocfm.checkpointTransitions.Add(ctx, 1, addOpt(
			attrFromCP.Int64(from), attrToCP.Int64(to), attrAdvanceOnly.Bool(o.advanceOnly)))
		eventAttrs := []attribute.KeyValue{
			attrReservationID.Int64(o.id), attrFromCP.Int64(from), attrToCP.Int64(to), attrAdvanceOnly.Bool(o.advanceOnly),
		}

		// 前のチェックポイントにいた時間。チェックポイントに入った時刻が無い
		// (この計装を入れる前から進行中だったチーム等)ときは開始時刻から測る。
		if from != checkpointNone {
			since := o.checkpointAt
			if since == nil {
				since = o.playingAt
			}
			if since != nil {
				stay := secondsBetween(*since, o.now)
				ocfm.checkpointDuration.Record(ctx, stay, recOpt(attrCheckpoint.Int64(from)))
				eventAttrs = append(eventAttrs, attribute.Float64("ocf.mistery.checkpoint.stay.seconds", stay))
			}
		}

		// 前進したら、間を飛ばしたチェックポイントも含めて到達として数える
		// (他端末の報告をポーリングで取り込むと、一度に複数進むことがあるため)。
		// ループは有効なチェックポイントの範囲(0〜maxMisteryCheckpoint)に限る
		// (この検証を入れる前に保存された範囲外の値が残っていても回数が爆発しないように)。
		if to > from {
			for c := max(from+1, 0); c <= min(to, maxMisteryCheckpoint); c++ {
				ocfm.checkpointReached.Add(ctx, 1, addOpt(attrCheckpoint.Int64(c)))
			}
		}
		spanEvent(ctx, "ocf.mistery.checkpoint_changed", eventAttrs...)
	}

	if o.toProgress == nil {
		return
	}
	var before MisteryProgress
	if o.fromProgress != nil {
		before = *o.fromProgress
	}
	for _, room := range o.toProgress.Found {
		if !containsString(before.Found, room) {
			ocfm.roomFound.Add(ctx, 1, addOpt(attrRoom.String(room)))
			spanEvent(ctx, "ocf.mistery.room_found", attrReservationID.Int64(o.id), attrRoom.String(room))
		}
	}
	if before.ClearedAt == nil && o.toProgress.ClearedAt != nil {
		ocfm.misteryCleared.Add(ctx, 1)
		eventAttrs := []attribute.KeyValue{attrReservationID.Int64(o.id)}
		if o.toProgress.StartedAt != nil && *o.toProgress.ClearedAt >= *o.toProgress.StartedAt {
			d := float64(*o.toProgress.ClearedAt-*o.toProgress.StartedAt) / 1000
			ocfm.misteryClearDuration.Record(ctx, d)
			eventAttrs = append(eventAttrs, attribute.Float64("ocf.mistery.clear.seconds", d))
		}
		spanEvent(ctx, "ocf.mistery.cleared", eventAttrs...)
	}
}

func containsString(list []string, s string) bool {
	for _, v := range list {
		if v == s {
			return true
		}
	}
	return false
}

// --- シューティング ---

// shootingSummary はjudgeMissionsが集めた1ゲーム分の結果。
type shootingSummary struct {
	teamScore int64
	players   []shootingPlayerSummary
}

type shootingPlayerSummary struct {
	podID     *int64
	score     int64
	result    map[string]int64
	earned    []int64
	firstTime map[int64]bool
}

var missionNames = map[int64]string{
	missionRookie:    "rookie",
	missionSniper:    "sniper",
	missionAsteroid:  "asteroid",
	missionElemental: "elemental",
	missionTeam:      "team",
}

func missionName(id int64) string {
	if name, ok := missionNames[id]; ok {
		return name
	}
	return strconv.FormatInt(id, 10)
}

func recordShootingFinished(ctx context.Context, reservID int64, s shootingSummary) {
	ocfm.shootingPlayers.Record(ctx, int64(len(s.players)))
	ocfm.shootingTeamScore.Record(ctx, s.teamScore)
	spanEvent(ctx, "ocf.shooting.finished", attrReservationID.Int64(reservID),
		attribute.Int64("ocf.shooting.team.score", s.teamScore),
		attribute.Int("ocf.shooting.players", len(s.players)))

	for _, p := range s.players {
		ocfm.shootingScore.Record(ctx, p.score)
		if fired := p.result["shotsFired"]; fired > 0 {
			ocfm.shootingAccuracy.Record(ctx, float64(p.result["shotsHit"])/float64(fired))
		}
		for key, v := range p.result {
			if v > 0 {
				ocfm.shootingResult.Add(ctx, v, addOpt(attrResultKey.String(key)))
			}
		}
		for _, id := range p.earned {
			ocfm.missionAchieved.Add(ctx, 1, addOpt(attrMission.String(missionName(id)), attrFirstTime.Bool(p.firstTime[id])))
		}
		attrs := []attribute.KeyValue{
			attrReservationID.Int64(reservID),
			attribute.Int64("ocf.shooting.score", p.score),
			attribute.Int64Slice("ocf.shooting.missions", p.earned),
		}
		if p.podID != nil {
			attrs = append(attrs, attrPodID.Int64(*p.podID))
		}
		spanEvent(ctx, "ocf.shooting.player_result", attrs...)
	}
}

// --- クルー ---

func recordAttendeeAdded(ctx context.Context, reservID int64, reservType string, selfRegistered, claimed bool) {
	spanReservation(ctx, reservID, reservType)
	ocfm.attendeeAdded.Add(ctx, 1, addOpt(attrType.String(reservType),
		attrSelfRegister.Bool(selfRegistered), attrClaimedSlot.Bool(claimed)))
	spanEvent(ctx, "ocf.attendee.added", attrReservationID.Int64(reservID), attrType.String(reservType),
		attrSelfRegister.Bool(selfRegistered), attrClaimedSlot.Bool(claimed))
}

func recordAttendeeUpdated(ctx context.Context, m Member, fields []string, podChanged bool) {
	spanReservation(ctx, m.ReservID, "")
	for _, f := range fields {
		ocfm.attendeeUpdated.Add(ctx, 1, addOpt(attrField.String(f)))
	}
	if podChanged && m.PodID != nil {
		ocfm.podAssigned.Add(ctx, 1, addOpt(attrPodID.Int64(*m.PodID)))
	}
	spanEvent(ctx, "ocf.attendee.updated", attrReservationID.Int64(m.ReservID),
		attribute.Int64("ocf.attendee.id", m.ID), attribute.StringSlice(string(attrField), fields))
}

func recordAttendeeRemoved(ctx context.Context, reservID int64, reservType string) {
	spanReservation(ctx, reservID, reservType)
	ocfm.attendeeRemoved.Add(ctx, 1, addOpt(attrType.String(reservType)))
	spanEvent(ctx, "ocf.attendee.removed", attrReservationID.Int64(reservID), attrType.String(reservType))
}

func recordDebrisCollected(ctx context.Context, userID int64, debris []string, completed bool) {
	for _, d := range debris {
		ocfm.debrisCollected.Add(ctx, 1, addOpt(attrDebris.String(d)))
	}
	if completed {
		ocfm.collectionCompleted.Add(ctx, 1)
	}
	if len(debris) > 0 {
		spanEvent(ctx, "ocf.shooting.debris_collected", attribute.Int64("ocf.user.id", userID),
			attribute.StringSlice(string(attrDebris), debris), attribute.Bool("ocf.shooting.collection.completed", completed))
	}
}

func recordCollectionOverridden(ctx context.Context, userID int64, count int) {
	ocfm.collectionOverride.Add(ctx, 1)
	spanEvent(ctx, "ocf.shooting.collection_overridden", attribute.Int64("ocf.user.id", userID),
		attribute.Int("ocf.shooting.collection.count", count))
}

// --- ユーザー・知り合い・設定 ---

func recordUserCreated(ctx context.Context, u User) {
	ocfm.userCreated.Add(ctx, 1, addOpt(attrRanked.Bool(u.Ranked)))
	spanEvent(ctx, "ocf.user.created", attribute.Int64("ocf.user.id", u.ID), attrRanked.Bool(u.Ranked),
		attribute.Int("ocf.user.icon", int(u.Icon)), attribute.Int("ocf.user.warhead", int(u.Warhead)))
}

func recordUserUpdated(ctx context.Context, userID int64, fields []string) {
	for _, f := range fields {
		ocfm.userUpdated.Add(ctx, 1, addOpt(attrField.String(f)))
	}
	spanEvent(ctx, "ocf.user.updated", attribute.Int64("ocf.user.id", userID), attribute.StringSlice(string(attrField), fields))
}

func recordFriendsAdded(ctx context.Context, source string, n int64) {
	if n <= 0 {
		return
	}
	ocfm.friendAdded.Add(ctx, n, addOpt(attrFriendSource.String(source)))
	spanEvent(ctx, "ocf.friend.added", attrFriendSource.String(source), attribute.Int64("ocf.friend.count", n))
}

func recordAttractionSetting(ctx context.Context, s AttractionSetting) {
	ocfm.attractionSettingWrite.Add(ctx, 1, addOpt(attrType.String(s.Type), attrContinuous.Bool(s.ContinuousOperation)))
	spanEvent(ctx, "ocf.attraction.setting_updated", attrType.String(s.Type), attrContinuous.Bool(s.ContinuousOperation))
}

// --- DBから集計する現在値(ゲージ) ---

// registerStateGauges は、メトリクスの送信ごと(OTEL_METRIC_EXPORT_INTERVAL、
// デフォルト60秒)にDBから現在の状態を集計するゲージを登録する。イベント系の
// カウンターはプロセス再起動で0から数え直しになるが、こちらはDBが正なので
// 再起動やレプリカ数に関係なく「今プレイ中のチーム数」等をそのまま出せる。
// MeterProviderがno-op(ローカル開発)ならコールバックは呼ばれず、DBも叩かない。
func registerStateGauges(m metric.Meter, db *pgxpool.Pool) error {

	reservations, err := m.Int64ObservableGauge("ocf.reservations",
		metric.WithDescription("Current number of reservations by type and status (ocf.scope=all: every reservation, today: visit_at is today in JST)"),
		metric.WithUnit("{reservation}"))
	if err != nil {
		return err
	}
	overdue, err := m.Int64ObservableGauge("ocf.reservations.overdue",
		metric.WithDescription("Reservations still accepted although their visit_at has passed (teams waiting past their slot)"),
		metric.WithUnit("{reservation}"))
	if err != nil {
		return err
	}
	oldestWait, err := m.Float64ObservableGauge("ocf.reservations.overdue.max_delay",
		metric.WithDescription("How far past visit_at the most delayed accepted reservation is"),
		metric.WithUnit("s"))
	if err != nil {
		return err
	}
	playingElapsed, err := m.Float64ObservableGauge("ocf.reservations.playing.max_elapsed",
		metric.WithDescription("Longest time a currently playing team has been playing (since playing_at)"),
		metric.WithUnit("s"))
	if err != nil {
		return err
	}
	misteryTeams, err := m.Int64ObservableGauge("ocf.mistery.teams",
		metric.WithDescription("Mystery teams currently playing, by checkpoint (-1 = not reported yet)"),
		metric.WithUnit("{team}"))
	if err != nil {
		return err
	}
	users, err := m.Int64ObservableGauge("ocf.users",
		metric.WithDescription("Registered users (ocf.user.ranked tells whether they appear in the ranking)"),
		metric.WithUnit("{user}"))
	if err != nil {
		return err
	}
	dailyHigh, err := m.Int64ObservableGauge("ocf.shooting.daily_high_score.max",
		metric.WithDescription("Best shooting score of today (JST)"),
		metric.WithUnit("{point}"))
	if err != nil {
		return err
	}
	continuous, err := m.Int64ObservableGauge("ocf.attraction.continuous_operation",
		metric.WithDescription("1 while the attraction runs in continuous operation mode, else 0"),
		metric.WithUnit("1"))
	if err != nil {
		return err
	}

	_, err = m.RegisterCallback(func(ctx context.Context, o metric.Observer) error {
		ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
		defer cancel()

		// どれか1つの集計が失敗しても残りは出す(最後にまとめてエラーを返さず
		// ログに残すだけにする。返すとSDKが他の観測値ごと捨ててしまうため)。
		logErr := func(what string, err error) {
			if err != nil {
				log.Printf("otel: observe %s: %v", what, err)
			}
		}

		rows, err := db.Query(ctx, `
			SELECT type, status, count(*),
			       count(*) FILTER (WHERE (visit_at AT TIME ZONE 'Asia/Tokyo')::date = (now() AT TIME ZONE 'Asia/Tokyo')::date)
			FROM reserv GROUP BY type, status`)
		if err == nil {
			for rows.Next() {
				var t, s string
				var all, today int64
				if err = rows.Scan(&t, &s, &all, &today); err != nil {
					break
				}
				o.ObserveInt64(reservations, all, metric.WithAttributes(attrType.String(t), attrStatus.String(s), attrScope.String("all")))
				o.ObserveInt64(reservations, today, metric.WithAttributes(attrType.String(t), attrStatus.String(s), attrScope.String("today")))
			}
			rows.Close()
			if err == nil {
				err = rows.Err()
			}
		}
		logErr("reservations", err)

		rows, err = db.Query(ctx, `
			SELECT t.type,
			       count(r.id) FILTER (WHERE r.status = 'accepted' AND r.visit_at < now()),
			       COALESCE(EXTRACT(EPOCH FROM now() - min(r.visit_at) FILTER (WHERE r.status = 'accepted' AND r.visit_at < now())), 0),
			       COALESCE(EXTRACT(EPOCH FROM now() - min(r.playing_at) FILTER (WHERE r.status = 'playing')), 0)
			FROM unnest($1::text[]) AS t(type)
			LEFT JOIN reserv r ON r.type = t.type
			GROUP BY t.type`, attractionTypes)
		if err == nil {
			for rows.Next() {
				var t string
				var n int64
				var maxDelay, maxElapsed float64
				if err = rows.Scan(&t, &n, &maxDelay, &maxElapsed); err != nil {
					break
				}
				opt := metric.WithAttributes(attrType.String(t))
				o.ObserveInt64(overdue, n, opt)
				o.ObserveFloat64(oldestWait, maxDelay, opt)
				o.ObserveFloat64(playingElapsed, maxElapsed, opt)
			}
			rows.Close()
			if err == nil {
				err = rows.Err()
			}
		}
		logErr("overdue", err)

		rows, err = db.Query(ctx, `
			SELECT COALESCE(m.checkpoint_id, $1), count(*)
			FROM reserv r LEFT JOIN reserv_mistery_team m ON m.reserv_id = r.id
			WHERE r.type = 'mistery' AND r.status = 'playing'
			GROUP BY 1`, checkpointNone)
		if err == nil {
			for rows.Next() {
				var cp, n int64
				if err = rows.Scan(&cp, &n); err != nil {
					break
				}
				o.ObserveInt64(misteryTeams, n, metric.WithAttributes(attrCheckpoint.Int64(cp)))
			}
			rows.Close()
			if err == nil {
				err = rows.Err()
			}
		}
		logErr("mistery teams", err)

		var rankedUsers, unrankedUsers, best int64
		err = db.QueryRow(ctx, `
			SELECT count(*) FILTER (WHERE ranked), count(*) FILTER (WHERE NOT ranked),
			       COALESCE(max(daily_high_score) FILTER (WHERE daily_score_date = (now() AT TIME ZONE 'Asia/Tokyo')::date), 0)
			FROM user_shooting`).Scan(&rankedUsers, &unrankedUsers, &best)
		if err == nil {
			o.ObserveInt64(users, rankedUsers, metric.WithAttributes(attrRanked.Bool(true)))
			o.ObserveInt64(users, unrankedUsers, metric.WithAttributes(attrRanked.Bool(false)))
			o.ObserveInt64(dailyHigh, best)
		}
		logErr("users", err)

		rows, err = db.Query(ctx, `
			SELECT t.type, COALESCE(s.continuous_operation, false)
			FROM unnest($1::text[]) AS t(type)
			LEFT JOIN attraction_settings s ON s.type = t.type`, attractionTypes)
		if err == nil {
			for rows.Next() {
				var t string
				var on bool
				if err = rows.Scan(&t, &on); err != nil {
					break
				}
				v := int64(0)
				if on {
					v = 1
				}
				o.ObserveInt64(continuous, v, metric.WithAttributes(attrType.String(t)))
			}
			rows.Close()
			if err == nil {
				err = rows.Err()
			}
		}
		logErr("attraction settings", err)

		return nil
	}, reservations, overdue, oldestWait, playingElapsed, misteryTeams, users, dailyHigh, continuous)
	return err
}
