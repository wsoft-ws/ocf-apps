package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"testing"
	"time"

	"go.opentelemetry.io/otel/attribute"
	sdkmetric "go.opentelemetry.io/otel/sdk/metric"
	"go.opentelemetry.io/otel/sdk/metric/metricdata"
)

// withTestMetrics はocfmをManualReaderにつないだ計器へ差し替える。
func withTestMetrics(t *testing.T) *sdkmetric.ManualReader {
	t.Helper()
	reader := sdkmetric.NewManualReader()
	mp := sdkmetric.NewMeterProvider(sdkmetric.WithReader(reader))
	prev := ocfm
	ocfm = newOCFMetrics(mp.Meter(meterName))
	t.Cleanup(func() { ocfm = prev })
	return reader
}

func collectMetrics(t *testing.T, reader *sdkmetric.ManualReader) map[string]metricdata.Aggregation {
	t.Helper()
	var rm metricdata.ResourceMetrics
	if err := reader.Collect(context.Background(), &rm); err != nil {
		t.Fatalf("collect metrics: %v", err)
	}
	out := map[string]metricdata.Aggregation{}
	for _, sm := range rm.ScopeMetrics {
		for _, m := range sm.Metrics {
			out[m.Name] = m.Data
		}
	}
	return out
}

func matches(set attribute.Set, want []attribute.KeyValue) bool {
	for _, kv := range want {
		v, ok := set.Value(kv.Key)
		if !ok || v != kv.Value {
			return false
		}
	}
	return true
}

// counterValue は属性wantをすべて含むデータポイントの合計を返す。
func counterValue(t *testing.T, metrics map[string]metricdata.Aggregation, name string, want ...attribute.KeyValue) int64 {
	t.Helper()
	sum, ok := metrics[name].(metricdata.Sum[int64])
	if !ok {
		return 0
	}
	var total int64
	for _, dp := range sum.DataPoints {
		if matches(dp.Attributes, want) {
			total += dp.Value
		}
	}
	return total
}

// histogramCount は属性wantをすべて含むデータポイントの記録回数を返す。
func histogramCount(t *testing.T, metrics map[string]metricdata.Aggregation, name string, want ...attribute.KeyValue) uint64 {
	t.Helper()
	var total uint64
	switch h := metrics[name].(type) {
	case metricdata.Histogram[float64]:
		for _, dp := range h.DataPoints {
			if matches(dp.Attributes, want) {
				total += dp.Count
			}
		}
	case metricdata.Histogram[int64]:
		for _, dp := range h.DataPoints {
			if matches(dp.Attributes, want) {
				total += dp.Count
			}
		}
	}
	return total
}

func TestMetricsMisteryFlow(t *testing.T) {
	s := testServer(t)
	mux := s.routes()
	reader := withTestMetrics(t)

	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Now().Add(-time.Minute), "issuer": "staff", "type": "mistery",
	})
	var res Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil {
		t.Fatalf("decode reservation: %v", err)
	}
	for range 2 {
		doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", res.ID), nil)
	}
	path := fmt.Sprintf("/api/reservations/%d", res.ID)
	started := time.Now().UnixMilli()
	progress := func(stage int, found []string, cleared *int64) map[string]any {
		return map[string]any{"stage": stage, "found": found, "approved": false, "started_at": started, "cleared_at": cleared}
	}

	doJSON(t, mux, http.MethodPatch, path, map[string]any{"table_id": 3})
	doJSON(t, mux, http.MethodPatch, path, map[string]any{
		"status": "playing", "checkpoint_id": 0, "progress": progress(0, []string{}, nil), "advance_only": true,
	})
	// 他端末の報告を取り込んで1→3へ一気に進んだケース(2も到達として数える)
	doJSON(t, mux, http.MethodPatch, path, map[string]any{
		"status": "playing", "checkpoint_id": 3, "progress": progress(1, []string{"S308", "S508"}, nil), "advance_only": true,
	})
	// 遅れた端末の後退報告は無視される(遷移として数えない)
	doJSON(t, mux, http.MethodPatch, path, map[string]any{
		"status": "playing", "checkpoint_id": 1, "progress": progress(1, []string{}, nil), "advance_only": true,
	})
	cleared := time.Now().UnixMilli()
	rec = doJSON(t, mux, http.MethodPatch, path, map[string]any{
		"status": "done", "checkpoint_id": 11, "progress": progress(8, []string{"S308", "S508"}, &cleared), "advance_only": true,
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("mark done: %d %s", rec.Code, rec.Body.String())
	}
	var after Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &after); err != nil {
		t.Fatalf("decode reservation: %v", err)
	}
	if after.PlayingAt == nil {
		t.Fatalf("expected playing_at to be kept after done")
	}

	m := collectMetrics(t, reader)
	mistery := attrType.String("mistery")
	if got := counterValue(t, m, "ocf.reservation.created", mistery); got != 1 {
		t.Errorf("reservation.created = %d, want 1", got)
	}
	if got := counterValue(t, m, "ocf.attendee.added", mistery); got != 2 {
		t.Errorf("attendee.added = %d, want 2", got)
	}
	if got := counterValue(t, m, "ocf.reservation.status.transitions", mistery,
		attrFromStatus.String("accepted"), attrToStatus.String("playing")); got != 1 {
		t.Errorf("accepted->playing = %d, want 1", got)
	}
	if got := counterValue(t, m, "ocf.reservation.status.transitions", mistery,
		attrFromStatus.String("playing"), attrToStatus.String("done")); got != 1 {
		t.Errorf("playing->done = %d, want 1", got)
	}
	for name, want := range map[string]uint64{
		"ocf.reservation.wait.duration":  1,
		"ocf.reservation.start.offset":   1,
		"ocf.reservation.team.size":      1,
		"ocf.reservation.play.duration":  1,
		"ocf.reservation.total.duration": 1,
	} {
		if got := histogramCount(t, m, name, mistery); got != want {
			t.Errorf("%s count = %d, want %d", name, got, want)
		}
	}
	if got := histogramCount(t, m, "ocf.reservation.start.offset", attrTiming.String("late")); got != 1 {
		t.Errorf("start.offset late = %d, want 1", got)
	}
	if got := counterValue(t, m, "ocf.mistery.table.assigned", attrTableID.Int64(3)); got != 1 {
		t.Errorf("table.assigned = %d, want 1", got)
	}
	// none→0, 0→3, 3→11 の3回(後退報告は数えない)
	if got := counterValue(t, m, "ocf.mistery.checkpoint.transitions"); got != 3 {
		t.Errorf("checkpoint.transitions = %d, want 3", got)
	}
	for cp := int64(0); cp <= 11; cp++ {
		if got := counterValue(t, m, "ocf.mistery.checkpoint.reached", attrCheckpoint.Int64(cp)); got != 1 {
			t.Errorf("checkpoint.reached{%d} = %d, want 1", cp, got)
		}
	}
	// 0と3に滞在した時間
	if got := histogramCount(t, m, "ocf.mistery.checkpoint.duration"); got != 2 {
		t.Errorf("checkpoint.duration count = %d, want 2", got)
	}
	if got := counterValue(t, m, "ocf.mistery.room.found", attrRoom.String("S508")); got != 1 {
		t.Errorf("room.found{S508} = %d, want 1", got)
	}
	if got := counterValue(t, m, "ocf.mistery.cleared"); got != 1 {
		t.Errorf("mistery.cleared = %d, want 1", got)
	}
	if got := histogramCount(t, m, "ocf.mistery.clear.duration"); got != 1 {
		t.Errorf("clear.duration count = %d, want 1", got)
	}
}

func TestMetricsShootingFlow(t *testing.T) {
	s := testServer(t)
	mux := s.routes()
	reader := withTestMetrics(t)

	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": "alice"})
	var alice User
	if err := json.Unmarshal(rec.Body.Bytes(), &alice); err != nil {
		t.Fatalf("decode user: %v", err)
	}
	rec = doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Now().Add(time.Hour), "issuer": "staff", "type": "shooting",
	})
	var res Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil {
		t.Fatalf("decode reservation: %v", err)
	}
	// 同じ枠にもう1件は満杯
	rec = doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": res.VisitAt, "issuer": "staff", "type": "shooting",
	})
	if rec.Code != http.StatusConflict {
		t.Fatalf("expected slot full, got %d", rec.Code)
	}

	rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", res.ID), nil)
	var seat Member
	if err := json.Unmarshal(rec.Body.Bytes(), &seat); err != nil {
		t.Fatalf("decode attendee: %v", err)
	}
	attendee := fmt.Sprintf("/api/attendees/%d", seat.ID)
	doJSON(t, mux, http.MethodPatch, attendee, map[string]any{"user_id": alice.ID})
	doJSON(t, mux, http.MethodPatch, attendee, map[string]any{"pod_id": 2})

	path := fmt.Sprintf("/api/reservations/%d", res.ID)
	doJSON(t, mux, http.MethodPatch, path, map[string]any{"status": "playing"})
	doJSON(t, mux, http.MethodPatch, attendee, map[string]any{
		"score":  12_000,
		"result": map[string]int64{"shotsFired": 10, "shotsHit": 5, "antenna": 1, "bolt": 2},
	})
	doJSON(t, mux, http.MethodPatch, path, map[string]any{"status": "done"})
	// done→doneの再報告は1ゲームとして数え直さない
	doJSON(t, mux, http.MethodPatch, path, map[string]any{"status": "done"})

	m := collectMetrics(t, reader)
	shooting := attrType.String("shooting")
	if got := counterValue(t, m, "ocf.reservation.slot_full", shooting, attrOperation.String("create")); got != 1 {
		t.Errorf("slot_full = %d, want 1", got)
	}
	if got := counterValue(t, m, "ocf.shooting.pod.assigned", attrPodID.Int64(2)); got != 1 {
		t.Errorf("pod.assigned = %d, want 1", got)
	}
	if got := histogramCount(t, m, "ocf.reservation.wait.duration", shooting); got != 1 {
		t.Errorf("wait.duration = %d, want 1", got)
	}
	if got := histogramCount(t, m, "ocf.reservation.start.offset", attrTiming.String("early")); got != 1 {
		t.Errorf("start.offset early = %d, want 1", got)
	}
	if got := histogramCount(t, m, "ocf.reservation.play.duration", shooting); got != 1 {
		t.Errorf("play.duration = %d, want 1", got)
	}
	if got := counterValue(t, m, "ocf.reservation.status.transitions", shooting); got != 2 {
		t.Errorf("status.transitions = %d, want 2", got)
	}
	if got := histogramCount(t, m, "ocf.shooting.score"); got != 1 {
		t.Errorf("shooting.score count = %d, want 1", got)
	}
	if got := histogramCount(t, m, "ocf.shooting.accuracy"); got != 1 {
		t.Errorf("shooting.accuracy count = %d, want 1", got)
	}
	if got := counterValue(t, m, "ocf.shooting.result", attrResultKey.String("shotsFired")); got != 10 {
		t.Errorf("shooting.result{shotsFired} = %d, want 10", got)
	}
	if got := counterValue(t, m, "ocf.shooting.mission.achieved",
		attrMission.String("rookie"), attrFirstTime.Bool(true)); got != 1 {
		t.Errorf("mission.achieved{rookie, first} = %d, want 1", got)
	}
	if got := counterValue(t, m, "ocf.shooting.debris.collected"); got != 2 {
		t.Errorf("debris.collected = %d, want 2", got)
	}
	if got := counterValue(t, m, "ocf.user.created"); got != 1 {
		t.Errorf("user.created = %d, want 1", got)
	}
}

func TestStateGauges(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	reader := sdkmetric.NewManualReader()
	mp := sdkmetric.NewMeterProvider(sdkmetric.WithReader(reader))
	if err := registerStateGauges(mp.Meter(meterName), s.db); err != nil {
		t.Fatalf("register gauges: %v", err)
	}

	doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": "alice"})
	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Now().Add(-10 * time.Minute), "issuer": "staff", "type": "mistery",
	})
	var overdue Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &overdue); err != nil {
		t.Fatalf("decode reservation: %v", err)
	}
	rec = doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Now().Add(-90 * time.Minute), "issuer": "staff", "type": "mistery",
	})
	var playing Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &playing); err != nil {
		t.Fatalf("decode reservation: %v", err)
	}
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", playing.ID), map[string]any{"status": "playing", "checkpoint_id": 4})

	m := collectMetrics(t, reader)
	gauge := func(name string, want ...attribute.KeyValue) (float64, bool) {
		switch g := m[name].(type) {
		case metricdata.Gauge[int64]:
			for _, dp := range g.DataPoints {
				if matches(dp.Attributes, want) {
					return float64(dp.Value), true
				}
			}
		case metricdata.Gauge[float64]:
			for _, dp := range g.DataPoints {
				if matches(dp.Attributes, want) {
					return dp.Value, true
				}
			}
		}
		return 0, false
	}

	mistery := attrType.String("mistery")
	if v, _ := gauge("ocf.reservations", mistery, attrStatus.String("accepted"), attrScope.String("all")); v != 1 {
		t.Errorf("reservations{accepted} = %v, want 1", v)
	}
	if v, _ := gauge("ocf.reservations", mistery, attrStatus.String("playing"), attrScope.String("all")); v != 1 {
		t.Errorf("reservations{playing} = %v, want 1", v)
	}
	if v, _ := gauge("ocf.reservations.overdue", mistery); v != 1 {
		t.Errorf("reservations.overdue = %v, want 1", v)
	}
	if v, _ := gauge("ocf.reservations.overdue.max_delay", mistery); v < 500 {
		t.Errorf("overdue.max_delay = %v, want >= 500s", v)
	}
	if v, ok := gauge("ocf.reservations.overdue", attrType.String("shooting")); !ok || v != 0 {
		t.Errorf("reservations.overdue{shooting} = %v (present %v), want 0", v, ok)
	}
	if v, _ := gauge("ocf.mistery.teams", attrCheckpoint.Int64(4)); v != 1 {
		t.Errorf("mistery.teams{4} = %v, want 1", v)
	}
	if v, _ := gauge("ocf.users", attrRanked.Bool(true)); v != 1 {
		t.Errorf("users{ranked} = %v, want 1", v)
	}
	if _, ok := gauge("ocf.attraction.continuous_operation", attrType.String("shooting")); !ok {
		t.Errorf("attraction.continuous_operation{shooting} missing")
	}
}
