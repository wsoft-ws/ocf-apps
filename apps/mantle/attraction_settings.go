package main

import (
	"encoding/json"
	"net/http"
)

// attractionTypes はattraction_settingsで扱うtypeの全量(mcc側のRESERVATION_TYPESと同じ)。
// 設定行が無いtypeもデフォルト値で一覧に含めるため、固定の並びで持つ。
var attractionTypes = []string{"mistery", "shooting"}

type AttractionSetting struct {
	Type                string `json:"type"`
	ContinuousOperation bool   `json:"continuous_operation"`
}

// listAttractionSettings はアトラクション単位の運営設定を全type分返す。行が無いtypeは
// continuous_operation=falseとして補って返す(未設定=通常運行がデフォルトのため)。
func (s *server) listAttractionSettings(w http.ResponseWriter, r *http.Request) {
	rows, err := s.db.Query(r.Context(), `SELECT type, continuous_operation FROM attraction_settings`)
	if err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to list attraction settings")
		return
	}
	defer rows.Close()

	continuousByType := map[string]bool{}
	for rows.Next() {
		var t string
		var continuous bool
		if err := rows.Scan(&t, &continuous); err != nil {
			writeError(w, r, http.StatusInternalServerError, "failed to list attraction settings")
			return
		}
		continuousByType[t] = continuous
	}
	if err := rows.Err(); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to list attraction settings")
		return
	}

	out := make([]AttractionSetting, 0, len(attractionTypes))
	for _, t := range attractionTypes {
		out = append(out, AttractionSetting{Type: t, ContinuousOperation: continuousByType[t]})
	}
	writeJSON(w, http.StatusOK, out)
}

// updateAttractionSetting はtype単位の設定をUPSERTする(予約と違い1:1の行なので
// 作成と更新を分けない)。
func (s *server) updateAttractionSetting(w http.ResponseWriter, r *http.Request) {
	t := r.PathValue("type")
	if !validReservationType(t) {
		writeError(w, r, http.StatusBadRequest, "type must be one of mistery, shooting")
		return
	}

	var in struct {
		ContinuousOperation bool `json:"continuous_operation"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid request body")
		return
	}

	if _, err := s.db.Exec(r.Context(), `
		INSERT INTO attraction_settings (type, continuous_operation) VALUES ($1, $2)
		ON CONFLICT (type) DO UPDATE SET continuous_operation = EXCLUDED.continuous_operation`,
		t, in.ContinuousOperation); err != nil {
		writeError(w, r, http.StatusInternalServerError, "failed to update attraction setting")
		return
	}

	out := AttractionSetting{Type: t, ContinuousOperation: in.ContinuousOperation}
	recordAttractionSetting(r.Context(), out)
	writeJSON(w, http.StatusOK, out)
}
