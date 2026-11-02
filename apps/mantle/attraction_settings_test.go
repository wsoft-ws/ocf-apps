package main

import (
	"encoding/json"
	"net/http"
	"testing"
)

func TestAttractionSettings(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	// デフォルトは両typeともfalse。
	rec := doJSON(t, mux, http.MethodGet, "/api/attraction-settings", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("list: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var list []AttractionSetting
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list response: %v", err)
	}
	if len(list) != 2 || list[0] != (AttractionSetting{Type: "mistery", ContinuousOperation: false}) ||
		list[1] != (AttractionSetting{Type: "shooting", ContinuousOperation: false}) {
		t.Fatalf("unexpected default settings: %+v", list)
	}

	// shootingだけ随時運行に切り替える。
	rec = doJSON(t, mux, http.MethodPut, "/api/attraction-settings/shooting", map[string]any{
		"continuous_operation": true,
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("update: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	rec = doJSON(t, mux, http.MethodGet, "/api/attraction-settings", nil)
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list response: %v", err)
	}
	if list[0].ContinuousOperation != false || list[1].ContinuousOperation != true {
		t.Fatalf("expected only shooting to be continuous, got %+v", list)
	}

	// 不正なtypeは400。
	rec = doJSON(t, mux, http.MethodPut, "/api/attraction-settings/unknown", map[string]any{
		"continuous_operation": true,
	})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("update invalid type: expected 400, got %d: %s", rec.Code, rec.Body.String())
	}
}
