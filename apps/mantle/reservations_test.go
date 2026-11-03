package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"sync"
	"testing"
	"time"
)

func testServer(t *testing.T) *server {
	t.Helper()

	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		databaseURL = os.Getenv("DATABASE_URL")
	}
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL or DATABASE_URL must be set to run this test")
	}

	ctx := context.Background()
	db, err := connectDB(ctx, databaseURL)
	if err != nil {
		t.Fatalf("connect to database: %v", err)
	}
	t.Cleanup(db.Close)

	if _, err := db.Exec(ctx, `TRUNCATE reserv, reserv_member, reserv_mistery_team, reserv_shooting_member, user_friends, user_shooting, users, collected_debris, attraction_settings RESTART IDENTITY CASCADE`); err != nil {
		t.Fatalf("reset schema: %v", err)
	}

	return &server{db: db}
}

func doJSON(t *testing.T, mux http.Handler, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()

	var reqBody *bytes.Buffer
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal request body: %v", err)
		}
		reqBody = bytes.NewBuffer(b)
	} else {
		reqBody = bytes.NewBuffer(nil)
	}

	req := httptest.NewRequest(method, path, reqBody)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestReservationCRUD(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	visitAt := time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC)

	// Create
	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": visitAt,
		"issuer":   "staff-a",
		"type":     "shooting",
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("create: expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	var created Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decode create response: %v", err)
	}
	if created.Issuer != "staff-a" || !created.VisitAt.Equal(visitAt) || created.Type != "shooting" {
		t.Fatalf("unexpected created reservation: %+v", created)
	}

	// Get
	rec = doJSON(t, mux, http.MethodGet, "/api/reservations/1", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("get: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	// List
	rec = doJSON(t, mux, http.MethodGet, "/api/reservations", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("list: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var list []Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list response: %v", err)
	}
	if len(list) != 1 {
		t.Fatalf("expected 1 reservation, got %d", len(list))
	}

	// Update
	rec = doJSON(t, mux, http.MethodPatch, "/api/reservations/1", map[string]any{
		"issuer": "staff-b",
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("update: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var updated Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &updated); err != nil {
		t.Fatalf("decode update response: %v", err)
	}
	if updated.Issuer != "staff-b" || !updated.VisitAt.Equal(visitAt) {
		t.Fatalf("unexpected updated reservation: %+v", updated)
	}
	if updated.Status != "accepted" {
		t.Fatalf("expected default status accepted, got %q", updated.Status)
	}

	// Update status
	rec = doJSON(t, mux, http.MethodPatch, "/api/reservations/1", map[string]any{
		"status": "playing",
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("update status: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &updated); err != nil {
		t.Fatalf("decode update status response: %v", err)
	}
	if updated.Status != "playing" {
		t.Fatalf("expected status playing, got %q", updated.Status)
	}

	// Update status with invalid value
	rec = doJSON(t, mux, http.MethodPatch, "/api/reservations/1", map[string]any{
		"status": "bogus",
	})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("update invalid status: expected 400, got %d: %s", rec.Code, rec.Body.String())
	}

	// done_at: becomes set when status moves to done, cleared again if status moves away
	rec = doJSON(t, mux, http.MethodPatch, "/api/reservations/1", map[string]any{
		"status": "done",
	})
	var withDoneAt Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &withDoneAt); err != nil {
		t.Fatalf("decode update status response: %v", err)
	}
	if withDoneAt.DoneAt == nil {
		t.Fatalf("expected done_at to be set after status=done, got %+v", withDoneAt)
	}

	rec = doJSON(t, mux, http.MethodPatch, "/api/reservations/1", map[string]any{
		"status": "playing",
	})
	var withoutDoneAt Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &withoutDoneAt); err != nil {
		t.Fatalf("decode update status response: %v", err)
	}
	if withoutDoneAt.DoneAt != nil {
		t.Fatalf("expected done_at to be cleared after status moves away from done, got %+v", withoutDoneAt)
	}

	// Add attendee
	rec = doJSON(t, mux, http.MethodPost, "/api/reservations/1/attendees", nil)
	if rec.Code != http.StatusCreated {
		t.Fatalf("add attendee: expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	var attendee Member
	if err := json.Unmarshal(rec.Body.Bytes(), &attendee); err != nil {
		t.Fatalf("decode attendee response: %v", err)
	}
	if attendee.ReservID != 1 {
		t.Fatalf("unexpected attendee: %+v", attendee)
	}

	// Get again, expect attendee embedded
	rec = doJSON(t, mux, http.MethodGet, "/api/reservations/1", nil)
	var withAttendee Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &withAttendee); err != nil {
		t.Fatalf("decode get response: %v", err)
	}
	if len(withAttendee.Members) != 1 {
		t.Fatalf("expected 1 attendee, got %d", len(withAttendee.Members))
	}

	// List: member_countに人数が反映される(mcc一覧のバッジが0固定になっていた不具合)
	rec = doJSON(t, mux, http.MethodGet, "/api/reservations", nil)
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list response: %v", err)
	}
	if len(list) != 1 || list[0].MemberCount == nil || *list[0].MemberCount != 1 {
		t.Fatalf("expected member_count 1, got %+v", list)
	}

	// Assign pod
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", attendee.ID), map[string]any{
		"pod_id": 5,
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("assign pod: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var withPod Member
	if err := json.Unmarshal(rec.Body.Bytes(), &withPod); err != nil {
		t.Fatalf("decode assign pod response: %v", err)
	}
	if withPod.PodID == nil || *withPod.PodID != 5 {
		t.Fatalf("unexpected attendee after pod assignment: %+v", withPod)
	}

	// Record game result
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", attendee.ID), map[string]any{
		"score":  12500,
		"result": map[string]int64{"debris": 85, "asteroid": 12},
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("record result: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var withResult Member
	if err := json.Unmarshal(rec.Body.Bytes(), &withResult); err != nil {
		t.Fatalf("decode record result response: %v", err)
	}
	if withResult.Score == nil || *withResult.Score != 12500 || withResult.Result == nil || (*withResult.Result)["debris"] != 85 || (*withResult.Result)["asteroid"] != 12 {
		t.Fatalf("unexpected attendee after recording result: %+v", withResult)
	}
	// pod_id set earlier must survive an update that doesn't touch it
	if withResult.PodID == nil || *withResult.PodID != 5 {
		t.Fatalf("expected pod_id to be preserved, got %+v", withResult)
	}

	// Delete attendee
	rec = doJSON(t, mux, http.MethodDelete, fmt.Sprintf("/api/attendees/%d", attendee.ID), nil)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("delete attendee: expected 204, got %d: %s", rec.Code, rec.Body.String())
	}

	// Delete reservation
	rec = doJSON(t, mux, http.MethodDelete, "/api/reservations/1", nil)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("delete reservation: expected 204, got %d: %s", rec.Code, rec.Body.String())
	}

	// Get after delete, expect 404
	rec = doJSON(t, mux, http.MethodGet, "/api/reservations/1", nil)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("get after delete: expected 404, got %d: %s", rec.Code, rec.Body.String())
	}
}

// mistery型は人数上限がなく(shootingの3名制限が適用されない)、Pod/スコアの
// 概念を持たない代わりにtable_id/checkpoint_idを持つ。
func TestMisteryReservation(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC),
		"issuer":   "staff-a",
		"type":     "mistery",
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("create: expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	var created Reservation
	_ = json.Unmarshal(rec.Body.Bytes(), &created)

	// 4人以上追加できる(shootingの3名制限が掛からない)
	for i := 0; i < 4; i++ {
		rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", created.ID), nil)
		if rec.Code != http.StatusCreated {
			t.Fatalf("add attendee %d: expected 201, got %d: %s", i, rec.Code, rec.Body.String())
		}
	}

	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/reservations/%d", created.ID), nil)
	var got Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode get response: %v", err)
	}
	if len(got.Members) != 4 {
		t.Fatalf("expected 4 members for a mistery reservation, got %d", len(got.Members))
	}
	// mistery型メンバーはshooting専用フィールド(score/result)を持たない
	if got.Members[0].Score != nil || got.Members[0].Result != nil {
		t.Fatalf("expected a mistery member to have no score/result, got %+v", got.Members[0])
	}

	// table_id/checkpoint_idの更新
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", created.ID), map[string]any{
		"table_id":      3,
		"checkpoint_id": 1,
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("update mistery team: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var updated Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &updated); err != nil {
		t.Fatalf("decode update response: %v", err)
	}
	if updated.TableID == nil || *updated.TableID != 3 || updated.CheckpointID == nil || *updated.CheckpointID != 1 {
		t.Fatalf("unexpected mistery team fields: %+v", updated)
	}

	// pod_id/scoreのようなshooting専用フィールドは更新できない(400)
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", got.Members[0].ID), map[string]any{
		"pod_id": 1,
	})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("assign pod to mistery member: expected 400, got %d: %s", rec.Code, rec.Body.String())
	}

	// 逆に、shooting型の予約にtable_id/checkpoint_idは設定できない(400)
	rec = doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC),
		"issuer":   "staff-a",
		"type":     "shooting",
	})
	var shooting Reservation
	_ = json.Unmarshal(rec.Body.Bytes(), &shooting)
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", shooting.ID), map[string]any{
		"table_id": 1,
	})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("set table_id on shooting reservation: expected 400, got %d: %s", rec.Code, rec.Body.String())
	}
}

// 前進のみ(advance_only)の更新では、謎解きアプリの複数端末がそれぞれ進捗を
// 報告しても、checkpoint_id/statusが後退しないことを確認する。運営(mcc)の
// 手動更新(advance_onlyなし)では送った値がそのまま入る。
func TestMisteryReservationAdvanceOnly(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC),
		"issuer":   "staff-a",
		"type":     "mistery",
	})
	var created Reservation
	_ = json.Unmarshal(rec.Body.Bytes(), &created)

	patch := func(body map[string]any) Reservation {
		t.Helper()
		rec := doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", created.ID), body)
		if rec.Code != http.StatusOK {
			t.Fatalf("patch %v: expected 200, got %d: %s", body, rec.Code, rec.Body.String())
		}
		var r Reservation
		if err := json.Unmarshal(rec.Body.Bytes(), &r); err != nil {
			t.Fatalf("decode patch response: %v", err)
		}
		return r
	}

	// ある端末が段階3まで進めて、業務開始(playing)を報告する
	got := patch(map[string]any{"status": "playing", "checkpoint_id": 3, "advance_only": true})
	if got.Status != "playing" || got.CheckpointID == nil || *got.CheckpointID != 3 {
		t.Fatalf("after advance to 3: %+v", got)
	}

	// 遅れた端末が段階1を報告しても、進行は巻き戻らない
	got = patch(map[string]any{"status": "playing", "checkpoint_id": 1, "advance_only": true})
	if got.CheckpointID == nil || *got.CheckpointID != 3 {
		t.Fatalf("backward checkpoint should be ignored: %+v", got)
	}

	// 先に進む報告は反映される
	got = patch(map[string]any{"checkpoint_id": 5, "advance_only": true})
	if got.CheckpointID == nil || *got.CheckpointID != 5 {
		t.Fatalf("forward checkpoint should apply: %+v", got)
	}

	// クリア(done)後に、別端末のplaying報告でstatusが引き戻らない
	got = patch(map[string]any{"status": "done", "checkpoint_id": 11, "advance_only": true})
	if got.Status != "done" || got.CheckpointID == nil || *got.CheckpointID != 11 {
		t.Fatalf("after done: %+v", got)
	}
	got = patch(map[string]any{"status": "playing", "checkpoint_id": 6, "advance_only": true})
	if got.Status != "done" || *got.CheckpointID != 11 {
		t.Fatalf("playing after done should be ignored: %+v", got)
	}

	// 運営の手動更新(advance_onlyなし)は、後退でもそのまま書ける(やり直し対応)
	got = patch(map[string]any{"status": "playing", "checkpoint_id": 2})
	if got.Status != "playing" || *got.CheckpointID != 2 {
		t.Fatalf("manual override should apply: %+v", got)
	}
}

// shootingは筐体が1台なので同じ枠に2件目を取ろうとすると409、misteryはテーブルが
// 複数あるので6件目まで取れて7件目で409になることを確認する。
func TestReservationSlotCapacity(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	visitAt := time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC)
	nearby := visitAt.Add(5 * time.Minute) // 同じ15分枠に重なる時間

	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": visitAt, "issuer": "staff-a", "type": "shooting",
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("1st shooting create: expected 201, got %d: %s", rec.Code, rec.Body.String())
	}

	rec = doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": nearby, "issuer": "staff-a", "type": "shooting",
	})
	if rec.Code != http.StatusConflict {
		t.Fatalf("2nd shooting create in same slot: expected 409, got %d: %s", rec.Code, rec.Body.String())
	}

	// 枠から十分離れていれば空いている
	rec = doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": visitAt.Add(time.Hour), "issuer": "staff-a", "type": "shooting",
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("shooting create in a different slot: expected 201, got %d: %s", rec.Code, rec.Body.String())
	}

	for i := 0; i < 6; i++ {
		rec = doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
			"visit_at": nearby, "issuer": "staff-a", "type": "mistery",
		})
		if rec.Code != http.StatusCreated {
			t.Fatalf("mistery create %d: expected 201, got %d: %s", i, rec.Code, rec.Body.String())
		}
	}
	rec = doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": nearby, "issuer": "staff-a", "type": "mistery",
	})
	if rec.Code != http.StatusConflict {
		t.Fatalf("7th mistery create in same slot: expected 409, got %d: %s", rec.Code, rec.Body.String())
	}
}

// 容量チェックは「重なる予約の件数」ではなく瞬間ごとの同時占有数のピークで行う。
// 互いには重ならない予約同士(先頭3件と後続2件)をまとめて数えると実際には空きが
// あるのに満杯と誤判定してしまうため、それが起きないことを確認する。
func TestReservationSlotCapacityPeakOccupancy(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	base := time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC)

	for i := 0; i < 4; i++ {
		rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
			"visit_at": base, "issuer": "staff-a", "type": "mistery",
		})
		if rec.Code != http.StatusCreated {
			t.Fatalf("mistery @10:00 create %d: expected 201, got %d: %s", i, rec.Code, rec.Body.String())
		}
	}
	for i := 0; i < 2; i++ {
		rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
			"visit_at": base.Add(time.Hour), "issuer": "staff-a", "type": "mistery",
		})
		if rec.Code != http.StatusCreated {
			t.Fatalf("mistery @11:00 create %d: expected 201, got %d: %s", i, rec.Code, rec.Body.String())
		}
	}

	// 10:40開始は10:00組(11:00に終わる)と11:00組の両方と重なるが、同時に生きている
	// のはどちらか一方だけなのでピークは5件にしかならず、2件まで(ピーク6件まで)は入る。
	for i := 0; i < 2; i++ {
		rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
			"visit_at": base.Add(40 * time.Minute), "issuer": "staff-a", "type": "mistery",
		})
		if rec.Code != http.StatusCreated {
			t.Fatalf("mistery @10:40 create %d: expected 201, got %d: %s", i, rec.Code, rec.Body.String())
		}
	}

	// 3件目でピークが7件になり容量(6)を超えるので409
	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": base.Add(40 * time.Minute), "issuer": "staff-a", "type": "mistery",
	})
	if rec.Code != http.StatusConflict {
		t.Fatalf("3rd mistery @10:40 create: expected 409, got %d: %s", rec.Code, rec.Body.String())
	}
}

// 作成時だけでなく、予約を別の枠へ移動したり、キャンセル/エラーから復帰させて
// 改めて枠を占有する場合も容量チェックが効くことを確認する。
func TestReservationSlotCapacityOnUpdate(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	early := time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC)
	later := early.Add(time.Hour)

	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": early, "issuer": "staff-a", "type": "shooting",
	})
	var first Reservation
	_ = json.Unmarshal(rec.Body.Bytes(), &first)

	rec = doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": later, "issuer": "staff-a", "type": "shooting",
	})
	var second Reservation
	_ = json.Unmarshal(rec.Body.Bytes(), &second)

	// 既に埋まっている枠へ2件目を移動しようとすると409
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", second.ID), map[string]any{
		"visit_at": early,
	})
	if rec.Code != http.StatusConflict {
		t.Fatalf("move into a full slot: expected 409, got %d: %s", rec.Code, rec.Body.String())
	}

	// 1件目をキャンセルすれば枠が空き、2件目を移動できる
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", first.ID), map[string]any{
		"status": "canceled",
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("cancel 1st: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", second.ID), map[string]any{
		"visit_at": early,
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("move into a now-empty slot: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	// キャンセルした1件目を同じ枠へ復帰させようとすると、2件目が既に入っているので409
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", first.ID), map[string]any{
		"status": "accepted",
	})
	if rec.Code != http.StatusConflict {
		t.Fatalf("reactivate into a now-full slot: expected 409, got %d: %s", rec.Code, rec.Body.String())
	}
}

// progressはcheckpoint_idと同じ基準で前進のみ更新される(geofrontの複数端末が
// 前後してポーリング結果を報告しても、古い方のfoundで新しい方を巻き戻さない)。
// 一方、運営(mcc)の手動更新(advance_only=false)は常に送った値で上書きする。
func TestReservationMisteryProgressAdvanceOnly(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC), "issuer": "staff-a", "type": "mistery",
	})
	var created Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decode created reservation: %v", err)
	}
	id := created.ID

	patch := func(body map[string]any) Reservation {
		rec := doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", id), body)
		if rec.Code != http.StatusOK {
			t.Fatalf("patch: expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
		var got Reservation
		if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
			t.Fatalf("decode patched reservation: %v", err)
		}
		return got
	}

	// 1台目が段階1(部屋S301を発見)まで進んだことを報告する。
	got := patch(map[string]any{
		"advance_only": true, "checkpoint_id": 2,
		"progress": map[string]any{"stage": 1, "found": []string{"S301"}},
	})
	if got.Progress == nil || len(got.Progress.Found) != 1 || got.Progress.Found[0] != "S301" {
		t.Fatalf("expected progress.found=[S301], got %+v", got.Progress)
	}

	// 遅れて届いた、まだS301を知らない(checkpoint_idが低い)古い報告は無視される。
	got = patch(map[string]any{
		"advance_only": true, "checkpoint_id": 1,
		"progress": map[string]any{"stage": 1, "found": []string{}},
	})
	if got.Progress == nil || len(got.Progress.Found) != 1 || got.Progress.Found[0] != "S301" {
		t.Fatalf("stale advance_only report should not roll back found, got %+v", got.Progress)
	}

	// 2台目がS402を見つけて同じcheckpoint_idで報告(同時発見でcheckpointが並ぶケース)。
	// 境界(>=)なので上書きされる。
	got = patch(map[string]any{
		"advance_only": true, "checkpoint_id": 2,
		"progress": map[string]any{"stage": 1, "found": []string{"S402"}},
	})
	if got.Progress == nil || len(got.Progress.Found) != 1 || got.Progress.Found[0] != "S402" {
		t.Fatalf("same-checkpoint advance_only report should overwrite, got %+v", got.Progress)
	}

	// checkpoint_idを指定しない(progressのみの)advance_only報告は、既存checkpointと
	// 比較できないため上書きされない。
	got = patch(map[string]any{
		"advance_only": true,
		"progress":     map[string]any{"stage": 0, "found": []string{}},
	})
	if got.Progress == nil || len(got.Progress.Found) != 1 || got.Progress.Found[0] != "S402" {
		t.Fatalf("advance_only report without checkpoint_id should not overwrite, got %+v", got.Progress)
	}

	// 運営の手動更新(advance_only=false)はcheckpoint_idの大小に関わらず送った値で上書きする。
	got = patch(map[string]any{
		"checkpoint_id": 0,
		"progress":      map[string]any{"stage": 0, "found": []string{}},
	})
	if got.Progress == nil || len(got.Progress.Found) != 0 {
		t.Fatalf("manual (non advance_only) update should overwrite unconditionally, got %+v", got.Progress)
	}

	// progressを指定しない更新では、既存のprogressが消えない。
	got = patch(map[string]any{"table_id": 5})
	if got.Progress == nil || len(got.Progress.Found) != 0 {
		t.Fatalf("update without progress should keep existing progress, got %+v", got.Progress)
	}
}

// hints_usedは前進のみの報告どうしで和集合をとる(チーム内の端末が別々に開いた
// ヒントをすべて数える)。運営の手動更新では送った値で上書きする。一覧(GET
// /api/reservations)でもcheckpoint_id/progressを返す(mccの謎解き管理ページ用)。
func TestReservationMisteryHintsUsed(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC), "issuer": "staff-a", "type": "mistery",
	})
	var created Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decode created reservation: %v", err)
	}
	path := fmt.Sprintf("/api/reservations/%d", created.ID)
	patch := func(body map[string]any) Reservation {
		rec := doJSON(t, mux, http.MethodPatch, path, body)
		if rec.Code != http.StatusOK {
			t.Fatalf("patch: expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
		var got Reservation
		if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
			t.Fatalf("decode patched reservation: %v", err)
		}
		return got
	}
	progress := func(hints []string) map[string]any {
		return map[string]any{"stage": 1, "found": []string{}, "hints_used": hints}
	}

	patch(map[string]any{"advance_only": true, "checkpoint_id": 1, "progress": progress([]string{"0-0-1", "1-0-1"})})
	got := patch(map[string]any{"advance_only": true, "checkpoint_id": 1, "progress": progress([]string{"1-0-1", "1-0-2"})})
	if got.Progress == nil || !reflect.DeepEqual(got.Progress.HintsUsed, []string{"0-0-1", "1-0-1", "1-0-2"}) {
		t.Fatalf("advance_only reports should union hints_used, got %+v", got.Progress)
	}

	// checkpoint_idが遅れている端末の報告はprogressとしては採用しないが、
	// その端末で開いたヒントは残す。
	patch(map[string]any{"advance_only": true, "checkpoint_id": 2, "progress": progress([]string{})})
	got = patch(map[string]any{"advance_only": true, "checkpoint_id": 1, "progress": map[string]any{
		"stage": 0, "found": []string{}, "hints_used": []string{"1-1-1"},
	}})
	if got.Progress == nil || got.Progress.Stage != 1 ||
		!reflect.DeepEqual(got.Progress.HintsUsed, []string{"0-0-1", "1-0-1", "1-0-2", "1-1-1"}) {
		t.Fatalf("stale report should keep progress but add its hints, got %+v", got.Progress)
	}

	rec = doJSON(t, mux, http.MethodGet, "/api/reservations", nil)
	var list []Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(list) != 1 || list[0].CheckpointID == nil || *list[0].CheckpointID != 2 ||
		list[0].Progress == nil || len(list[0].Progress.HintsUsed) != 4 {
		t.Fatalf("list should include checkpoint_id and progress, got %+v", list)
	}

	got = patch(map[string]any{"checkpoint_id": 0, "progress": progress([]string{})})
	if got.Progress == nil || len(got.Progress.HintsUsed) != 0 {
		t.Fatalf("manual update should overwrite hints_used, got %+v", got.Progress)
	}

	// 運営がcheckpoint_idだけ先に設定してprogressが無い予約でも、それより遅れた
	// 端末の報告のヒントは残る。
	rec = doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Date(2026, 11, 1, 11, 0, 0, 0, time.UTC), "issuer": "staff-a", "type": "mistery",
	})
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decode created reservation: %v", err)
	}
	path = fmt.Sprintf("/api/reservations/%d", created.ID)
	if got = patch(map[string]any{"checkpoint_id": 5}); got.Progress != nil {
		t.Fatalf("expected no progress yet, got %+v", got.Progress)
	}
	got = patch(map[string]any{"advance_only": true, "checkpoint_id": 1, "progress": progress([]string{"0-0-1"})})
	if got.CheckpointID == nil || *got.CheckpointID != 5 || got.Progress == nil ||
		got.Progress.Stage != 0 || !reflect.DeepEqual(got.Progress.HintsUsed, []string{"0-0-1"}) {
		t.Fatalf("stale report on a reservation without progress should keep only its hints, got checkpoint=%v progress=%+v",
			got.CheckpointID, got.Progress)
	}
}

// 同時に届いたadvance_onlyの報告でも、それぞれのhints_usedがすべて残る
// (ロック待ちのあとに古いhints_usedで和集合をとって上書きしない)。
func TestReservationMisteryHintsUsedConcurrent(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC), "issuer": "staff-a", "type": "mistery",
	})
	var created Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decode created reservation: %v", err)
	}
	path := fmt.Sprintf("/api/reservations/%d", created.ID)

	const n = 10
	var wg sync.WaitGroup
	codes := make([]int, n)
	for i := range n {
		wg.Add(1)
		go func() {
			defer wg.Done()
			codes[i] = doJSON(t, mux, http.MethodPatch, path, map[string]any{
				"advance_only": true, "checkpoint_id": 1,
				"progress": map[string]any{"stage": 1, "found": []string{}, "hints_used": []string{fmt.Sprintf("1-%d-1", i)}},
			}).Code
		}()
	}
	wg.Wait()
	for i, code := range codes {
		if code != http.StatusOK {
			t.Fatalf("patch %d: expected 200, got %d", i, code)
		}
	}

	rec = doJSON(t, mux, http.MethodGet, path, nil)
	var got Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode reservation: %v", err)
	}
	if got.Progress == nil || len(got.Progress.HintsUsed) != n {
		t.Fatalf("expected %d hints after concurrent reports, got %+v", n, got.Progress)
	}
}

// cleared_at/started_atは未設定(nil)でもキー自体を省略せず、明示的にnullで返す
// 必要がある(ClearedAt/StartedAtにomitemptyを付けてはいけない)。省略されると、
// geofront側のマージ(local ?? remote)がnullの代わりにundefinedを拾ってしまい、
// 未クリアなのにクリア済みと誤判定してreserv.statusをdoneに進めてしまう。
func TestReservationMisteryProgressNullTimestampsNotOmitted(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC), "issuer": "staff-a", "type": "mistery",
	})
	var created Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decode created reservation: %v", err)
	}

	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", created.ID), map[string]any{
		"advance_only": true, "checkpoint_id": 1,
		"progress": map[string]any{"stage": 0, "found": []string{}, "started_at": 1_700_000_000_000},
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("patch: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/reservations/%d", created.ID), nil)
	var raw map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &raw); err != nil {
		t.Fatalf("decode raw reservation: %v", err)
	}
	progress, ok := raw["progress"].(map[string]any)
	if !ok {
		t.Fatalf("expected progress object in response, got %+v", raw["progress"])
	}
	clearedAt, present := progress["cleared_at"]
	if !present {
		t.Fatalf("expected cleared_at key to be present (as null), but it was omitted: %+v", progress)
	}
	if clearedAt != nil {
		t.Fatalf("expected cleared_at to be null, got %v", clearedAt)
	}
}

func TestUpdateReservationRejectsOutOfRangeCheckpoint(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Now().Add(time.Hour), "issuer": "staff", "type": "mistery",
	})
	var res Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil {
		t.Fatalf("decode reservation: %v", err)
	}
	path := fmt.Sprintf("/api/reservations/%d", res.ID)

	for _, cp := range []int64{-1, maxMisteryCheckpoint + 1, 9223372036854775807} {
		rec = doJSON(t, mux, http.MethodPatch, path, map[string]any{"checkpoint_id": cp})
		if rec.Code != http.StatusBadRequest {
			t.Errorf("checkpoint_id=%d: expected 400, got %d: %s", cp, rec.Code, rec.Body.String())
		}
	}
	for _, cp := range []int64{0, maxMisteryCheckpoint} {
		rec = doJSON(t, mux, http.MethodPatch, path, map[string]any{"checkpoint_id": cp})
		if rec.Code != http.StatusOK {
			t.Errorf("checkpoint_id=%d: expected 200, got %d: %s", cp, rec.Code, rec.Body.String())
		}
	}
}
