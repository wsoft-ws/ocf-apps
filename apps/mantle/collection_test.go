package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"testing"
	"time"
)

// ゲームの結果(reserv_member.result)からデブリが回収済みになり、全種そろうと
// コレクターを選べることを確かめる。
func TestCollectionFromPlayResult(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": "alice"})
	var alice User
	if err := json.Unmarshal(rec.Body.Bytes(), &alice); err != nil {
		t.Fatalf("decode user: %v", err)
	}
	rec = doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Now().Add(time.Hour), "issuer": "staff", "type": "shooting",
	})
	var reservation Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &reservation); err != nil {
		t.Fatalf("decode reservation: %v", err)
	}
	rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", reservation.ID), nil)
	var seat Member
	if err := json.Unmarshal(rec.Body.Bytes(), &seat); err != nil {
		t.Fatalf("decode attendee: %v", err)
	}
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", seat.ID), map[string]any{"user_id": alice.ID})

	report := func(result map[string]int64) {
		rec := doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", seat.ID), map[string]any{"result": result})
		if rec.Code != http.StatusOK {
			t.Fatalf("report result: expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
	}
	collection := func() Collection {
		rec := doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/collection", alice.ID), nil)
		if rec.Code != http.StatusOK {
			t.Fatalf("get collection: expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
		var c Collection
		if err := json.Unmarshal(rec.Body.Bytes(), &c); err != nil {
			t.Fatalf("decode collection: %v", err)
		}
		return c
	}
	setCollector := func() int {
		return doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", alice.ID), map[string]any{"icon": collectorIcon}).Code
	}

	if c := collection(); c.Total != len(debrisKinds) || len(c.Found) != 0 || c.Found == nil {
		t.Fatalf("expected an empty collection, got %+v", c)
	}

	// デブリ以外(小惑星)や0回のものは数えない
	report(map[string]int64{"asteroid": 3, "record": 1, "suit": 2, "bolt": 0})
	c := collection()
	if len(c.Found) != 2 {
		t.Fatalf("expected record and suit, got %+v", c.Found)
	}
	firstFoundAt := c.Found[0].FoundAt

	// 同じデブリをまた撃っても、最初に回収した日時のまま
	report(map[string]int64{"record": 5})
	if c := collection(); len(c.Found) != 2 || !c.Found[0].FoundAt.Equal(firstFoundAt) {
		t.Fatalf("collecting again should keep the first time, got %+v", c.Found)
	}

	if code := setCollector(); code != http.StatusForbidden {
		t.Fatalf("collector before complete: expected 403, got %d", code)
	}

	all := map[string]int64{}
	for _, kind := range debrisKinds {
		all[kind] = 1
	}
	report(all)
	if c := collection(); len(c.Found) != len(debrisKinds) {
		t.Fatalf("expected all %d kinds, got %+v", len(debrisKinds), c.Found)
	}
	if code := setCollector(); code != http.StatusOK {
		t.Fatalf("collector after complete: expected 200, got %d", code)
	}

	rec = doJSON(t, mux, http.MethodGet, "/api/users/999/collection", nil)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("unknown user: expected 404, got %d", rec.Code)
	}
}

// mcc運営画面から、ゲーム結果を介さず直接デブリの回収状況を書き換えられることを確かめる。
func TestSetCollection(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": "carol"})
	var carol User
	if err := json.Unmarshal(rec.Body.Bytes(), &carol); err != nil {
		t.Fatalf("decode user: %v", err)
	}

	rec = doJSON(t, mux, http.MethodPut, fmt.Sprintf("/api/users/%d/collection", carol.ID), map[string]any{"debris": []string{"suit", "record"}})
	if rec.Code != http.StatusOK {
		t.Fatalf("set collection: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var c Collection
	if err := json.Unmarshal(rec.Body.Bytes(), &c); err != nil {
		t.Fatalf("decode collection: %v", err)
	}
	if len(c.Found) != 2 {
		t.Fatalf("expected suit and record, got %+v", c.Found)
	}
	firstFoundAt := c.Found[0].FoundAt

	// 置き換え: suitを外してbatteryを増やす。recordの回収日時は作り直さない
	rec = doJSON(t, mux, http.MethodPut, fmt.Sprintf("/api/users/%d/collection", carol.ID), map[string]any{"debris": []string{"record", "battery"}})
	if rec.Code != http.StatusOK {
		t.Fatalf("replace collection: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &c)
	if len(c.Found) != 2 {
		t.Fatalf("expected record and battery, got %+v", c.Found)
	}
	for _, d := range c.Found {
		if d.Debris == "suit" {
			t.Fatalf("suit should have been removed, got %+v", c.Found)
		}
		if d.Debris == "record" && !d.FoundAt.Equal(firstFoundAt) {
			t.Fatalf("record's found_at should be kept, got %+v, want %v", d, firstFoundAt)
		}
	}

	// 不明な種類名は400
	rec = doJSON(t, mux, http.MethodPut, fmt.Sprintf("/api/users/%d/collection", carol.ID), map[string]any{"debris": []string{"asteroid"}})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("unknown debris: expected 400, got %d", rec.Code)
	}

	// 全部外すと空になる
	rec = doJSON(t, mux, http.MethodPut, fmt.Sprintf("/api/users/%d/collection", carol.ID), map[string]any{"debris": []string{}})
	if rec.Code != http.StatusOK {
		t.Fatalf("clear collection: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &c)
	if len(c.Found) != 0 {
		t.Fatalf("expected empty collection, got %+v", c.Found)
	}

	rec = doJSON(t, mux, http.MethodPut, "/api/users/999/collection", map[string]any{"debris": []string{}})
	if rec.Code != http.StatusNotFound {
		t.Fatalf("unknown user: expected 404, got %d", rec.Code)
	}
}

// 新規ユーザーは、まだ何も回収していないのでコレクターを選べない。
func TestCollectorLockedForNewUser(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": "bob", "icon": collectorIcon})
	if rec.Code != http.StatusForbidden {
		t.Fatalf("create with collector icon: expected 403, got %d: %s", rec.Code, rec.Body.String())
	}
}
