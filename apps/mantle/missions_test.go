package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"testing"
	"time"
)

// 予約がdoneになったタイミングで、rookie(個人スコア)・sniper(命中率)・team(チーム合計)の
// ミッションがachievement_idsに追記されることを確かめる。
func TestMissionsJudgedOnReservationDone(t *testing.T) {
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

	// rookie(10,000+)とteam(200,000+、1人チームなので個人スコアと同じ)の両方を満たすスコア。
	// 小惑星は1発も撃っていないのでasteroidミッションも成立する。命中率は90/100=90%でsniperも成立する。
	// pod_idも割り当てて「実際にプレイした」状態にする(未割り当てだとミッション対象から除外される)。
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", seat.ID), map[string]any{
		"pod_id": 1,
		"score":  250_000,
		"result": map[string]int64{"debris": 10, "shotsFired": 100, "shotsHit": 90},
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("report result: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d", alice.ID), nil)
	var before User
	if err := json.Unmarshal(rec.Body.Bytes(), &before); err != nil {
		t.Fatalf("decode user: %v", err)
	}
	if len(before.AchievementIDs) != 0 {
		t.Fatalf("expected no achievements before done, got %+v", before.AchievementIDs)
	}

	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", reservation.ID), map[string]any{"status": "done"})
	if rec.Code != http.StatusOK {
		t.Fatalf("mark done: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d", alice.ID), nil)
	var after User
	if err := json.Unmarshal(rec.Body.Bytes(), &after); err != nil {
		t.Fatalf("decode user: %v", err)
	}
	want := []int64{missionRookie, missionSniper, missionAsteroid, missionTeam}
	if len(after.AchievementIDs) != len(want) {
		t.Fatalf("expected achievements %v, got %+v", want, after.AchievementIDs)
	}
	for i, id := range want {
		if after.AchievementIDs[i] != id {
			t.Fatalf("expected achievements %v, got %+v", want, after.AchievementIDs)
		}
	}

	// すでに付与済みのミッションを再度doneにしても重複しない
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", reservation.ID), map[string]any{"status": "done"})
	if rec.Code != http.StatusOK {
		t.Fatalf("mark done again: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d", alice.ID), nil)
	var again User
	if err := json.Unmarshal(rec.Body.Bytes(), &again); err != nil {
		t.Fatalf("decode user: %v", err)
	}
	if len(again.AchievementIDs) != len(want) {
		t.Fatalf("expected no duplicate achievements, got %+v", again.AchievementIDs)
	}
}

// 予約がdoneになったとき、今回のscoreがhigh_score/daily_high_scoreに反映され、
// ランキング(今日のベストスコア)にも出ることを確かめる。
func TestDoneReservationUpdatesHighScore(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": "bob"})
	var bob User
	if err := json.Unmarshal(rec.Body.Bytes(), &bob); err != nil {
		t.Fatalf("decode user: %v", err)
	}
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", bob.ID), map[string]any{"ranked": true})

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
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", seat.ID), map[string]any{"user_id": bob.ID})
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", seat.ID), map[string]any{"pod_id": 1, "score": 12_345, "result": map[string]int64{}})

	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", reservation.ID), map[string]any{"status": "done"})
	if rec.Code != http.StatusOK {
		t.Fatalf("mark done: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d", bob.ID), nil)
	var after User
	if err := json.Unmarshal(rec.Body.Bytes(), &after); err != nil {
		t.Fatalf("decode user: %v", err)
	}
	if after.HighScore != 12_345 {
		t.Fatalf("expected high_score 12345, got %d", after.HighScore)
	}

	rec = doJSON(t, mux, http.MethodGet, "/api/ranking?limit=500", nil)
	var ranking OverallRanking
	if err := json.Unmarshal(rec.Body.Bytes(), &ranking); err != nil {
		t.Fatalf("decode ranking: %v", err)
	}
	found := false
	for _, e := range ranking.Daily {
		if e.ID == bob.ID && e.HighScore == 12_345 {
			found = true
		}
	}
	if !found {
		t.Fatalf("expected bob in today's ranking with score 12345, got %+v", ranking.Daily)
	}
}

// スコアが足りない場合はミッションが付与されないことを確かめる。
func TestMissionsNotJudgedWhenUnmet(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": "bob"})
	var bob User
	if err := json.Unmarshal(rec.Body.Bytes(), &bob); err != nil {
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
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", seat.ID), map[string]any{"user_id": bob.ID})
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", seat.ID), map[string]any{
		"pod_id": 1,
		"score":  100,
		"result": map[string]int64{"asteroid": 1},
	})

	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", reservation.ID), map[string]any{"status": "done"})
	if rec.Code != http.StatusOK {
		t.Fatalf("mark done: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d", bob.ID), nil)
	var after User
	if err := json.Unmarshal(rec.Body.Bytes(), &after); err != nil {
		t.Fatalf("decode user: %v", err)
	}
	if len(after.AchievementIDs) != 0 {
		t.Fatalf("expected no achievements, got %+v", after.AchievementIDs)
	}
}

// sniperは命中率90%未満では成立せず、1発も撃っていない(shotsFired=0)場合も
// 0割りで成立したことにならないことを確かめる。
func TestMissionsSniperAccuracyBoundary(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	slot := 0
	setup := func(name string, shotsFired, shotsHit int64) User {
		rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": name})
		var u User
		if err := json.Unmarshal(rec.Body.Bytes(), &u); err != nil {
			t.Fatalf("decode user: %v", err)
		}
		// 筐体1台(容量1)の枠衝突を避けるため、呼び出しごとに別の時間枠を使う。
		rec = doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
			"visit_at": time.Now().Add(time.Hour + time.Duration(slot)*time.Duration(reservationSlotMinutes("shooting"))*time.Minute), "issuer": "staff", "type": "shooting",
		})
		slot++
		var reservation Reservation
		if err := json.Unmarshal(rec.Body.Bytes(), &reservation); err != nil {
			t.Fatalf("decode reservation: %v", err)
		}
		rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", reservation.ID), nil)
		var seat Member
		if err := json.Unmarshal(rec.Body.Bytes(), &seat); err != nil {
			t.Fatalf("decode attendee: %v", err)
		}
		doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", seat.ID), map[string]any{"user_id": u.ID})
		doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", seat.ID), map[string]any{
			"pod_id": 1,
			"score":  1,
			"result": map[string]int64{"shotsFired": shotsFired, "shotsHit": shotsHit},
		})
		rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", reservation.ID), map[string]any{"status": "done"})
		if rec.Code != http.StatusOK {
			t.Fatalf("mark done: expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
		rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d", u.ID), nil)
		var after User
		if err := json.Unmarshal(rec.Body.Bytes(), &after); err != nil {
			t.Fatalf("decode user: %v", err)
		}
		return after
	}

	hasSniper := func(u User) bool {
		for _, id := range u.AchievementIDs {
			if id == missionSniper {
				return true
			}
		}
		return false
	}

	if u := setup("just-under", 100, 89); hasSniper(u) {
		t.Fatalf("expected 89%% accuracy not to earn sniper, got %+v", u.AchievementIDs)
	}
	if u := setup("exactly", 100, 90); !hasSniper(u) {
		t.Fatalf("expected 90%% accuracy to earn sniper, got %+v", u.AchievementIDs)
	}
	if u := setup("no-shots", 0, 0); hasSniper(u) {
		t.Fatalf("expected zero shotsFired not to earn sniper, got %+v", u.AchievementIDs)
	}
}

// elementalはエレメンタリオ5種(elementarioKinds)を全部倒していないと成立しないことを確かめる。
func TestMissionsElemental(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	slot := 0
	setup := func(name string, result map[string]int64) User {
		rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": name})
		var u User
		if err := json.Unmarshal(rec.Body.Bytes(), &u); err != nil {
			t.Fatalf("decode user: %v", err)
		}
		// 筐体1台(容量1)の枠衝突を避けるため、呼び出しごとに別の時間枠を使う。
		rec = doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
			"visit_at": time.Now().Add(time.Hour + time.Duration(slot)*time.Duration(reservationSlotMinutes("shooting"))*time.Minute), "issuer": "staff", "type": "shooting",
		})
		slot++
		var reservation Reservation
		if err := json.Unmarshal(rec.Body.Bytes(), &reservation); err != nil {
			t.Fatalf("decode reservation: %v", err)
		}
		rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", reservation.ID), nil)
		var seat Member
		if err := json.Unmarshal(rec.Body.Bytes(), &seat); err != nil {
			t.Fatalf("decode attendee: %v", err)
		}
		doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", seat.ID), map[string]any{"user_id": u.ID})
		body := map[string]any{"pod_id": 1, "score": 1, "result": result}
		doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", seat.ID), body)
		rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", reservation.ID), map[string]any{"status": "done"})
		if rec.Code != http.StatusOK {
			t.Fatalf("mark done: expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
		rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d", u.ID), nil)
		var after User
		if err := json.Unmarshal(rec.Body.Bytes(), &after); err != nil {
			t.Fatalf("decode user: %v", err)
		}
		return after
	}

	hasElemental := func(u User) bool {
		for _, id := range u.AchievementIDs {
			if id == missionElemental {
				return true
			}
		}
		return false
	}

	all := map[string]int64{}
	for _, kind := range elementarioKinds {
		all[kind] = 1
	}
	if u := setup("all-five", all); !hasElemental(u) {
		t.Fatalf("expected all 5 elementario kinds to earn elemental, got %+v", u.AchievementIDs)
	}

	missingOne := map[string]int64{}
	for _, kind := range elementarioKinds[:len(elementarioKinds)-1] {
		missingOne[kind] = 1
	}
	if u := setup("four-of-five", missingOne); hasElemental(u) {
		t.Fatalf("expected 4 of 5 elementario kinds not to earn elemental, got %+v", u.AchievementIDs)
	}
}

// Podを割り当てられなかった(=実際にプレイしなかった)メンバーは、score/resultが
// 初期値のままでもミッションを受け取らないことを確かめる。
func TestMissionsExcludeAttendeeWithoutPod(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": "alice"})
	var alice User
	if err := json.Unmarshal(rec.Body.Bytes(), &alice); err != nil {
		t.Fatalf("decode user: %v", err)
	}
	rec = doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"name": "carol"})
	var carol User
	if err := json.Unmarshal(rec.Body.Bytes(), &carol); err != nil {
		t.Fatalf("decode user: %v", err)
	}
	rec = doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Now().Add(time.Hour), "issuer": "staff", "type": "shooting",
	})
	var reservation Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &reservation); err != nil {
		t.Fatalf("decode reservation: %v", err)
	}

	// alice: Podを割り当てられ、実際にプレイしてrookie/asteroid/teamを満たす結果を送る
	rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", reservation.ID), nil)
	var aliceSeat Member
	if err := json.Unmarshal(rec.Body.Bytes(), &aliceSeat); err != nil {
		t.Fatalf("decode attendee: %v", err)
	}
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", aliceSeat.ID), map[string]any{"user_id": alice.ID})
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", aliceSeat.ID), map[string]any{
		"pod_id": 1,
		"score":  250_000,
		"result": map[string]int64{"debris": 10},
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("report result: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	// carol: 枠に割り当てられただけでPodは持たない(実際にはプレイしていない)
	rec = doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", reservation.ID), nil)
	var carolSeat Member
	if err := json.Unmarshal(rec.Body.Bytes(), &carolSeat); err != nil {
		t.Fatalf("decode attendee: %v", err)
	}
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", carolSeat.ID), map[string]any{"user_id": carol.ID})
	if rec.Code != http.StatusOK {
		t.Fatalf("assign carol: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/reservations/%d", reservation.ID), map[string]any{"status": "done"})
	if rec.Code != http.StatusOK {
		t.Fatalf("mark done: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d", alice.ID), nil)
	var aliceAfter User
	if err := json.Unmarshal(rec.Body.Bytes(), &aliceAfter); err != nil {
		t.Fatalf("decode user: %v", err)
	}
	if want := []int64{missionRookie, missionAsteroid, missionTeam}; len(aliceAfter.AchievementIDs) != len(want) {
		t.Fatalf("expected alice to earn %v, got %+v", want, aliceAfter.AchievementIDs)
	}

	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d", carol.ID), nil)
	var carolAfter User
	if err := json.Unmarshal(rec.Body.Bytes(), &carolAfter); err != nil {
		t.Fatalf("decode user: %v", err)
	}
	if len(carolAfter.AchievementIDs) != 0 {
		t.Fatalf("expected carol (no pod, never played) to earn nothing, got %+v", carolAfter.AchievementIDs)
	}
}
