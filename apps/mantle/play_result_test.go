package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"testing"
	"time"
)

// ゲームの結果(attendeeのscore)が、割り当てられたユーザーのハイスコア・デイリーに反映され、
// デイリー1位になったらクラウンが解放されることを確かめる。
func TestPlayResultUpdatesUser(t *testing.T) {
	s := testServer(t)
	mux := s.routes()

	newUser := func(nickname string) User {
		rec := doJSON(t, mux, http.MethodPost, "/api/users", map[string]any{"nickname": nickname})
		var u User
		if err := json.Unmarshal(rec.Body.Bytes(), &u); err != nil {
			t.Fatalf("decode user: %v", err)
		}
		return u
	}
	getUser := func(id int64) User {
		rec := doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d", id), nil)
		var u User
		if err := json.Unmarshal(rec.Body.Bytes(), &u); err != nil {
			t.Fatalf("decode user: %v", err)
		}
		return u
	}
	alice, bob := newUser("alice"), newUser("bob")

	rec := doJSON(t, mux, http.MethodPost, "/api/reservations", map[string]any{
		"visit_at": time.Now().Add(time.Hour), "issuer": "staff",
	})
	var reservation Reservation
	if err := json.Unmarshal(rec.Body.Bytes(), &reservation); err != nil {
		t.Fatalf("decode reservation: %v", err)
	}
	seat := func(user User) int64 {
		rec := doJSON(t, mux, http.MethodPost, fmt.Sprintf("/api/reservations/%d/attendees", reservation.ID), nil)
		var a Attendee
		if err := json.Unmarshal(rec.Body.Bytes(), &a); err != nil {
			t.Fatalf("decode attendee: %v", err)
		}
		rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", a.ID), map[string]any{"user_id": user.ID})
		if rec.Code != http.StatusOK {
			t.Fatalf("assign user: expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
		return a.ID
	}
	report := func(attendeeID, score int64) {
		rec := doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/attendees/%d", attendeeID), map[string]any{
			"score": score, "shots_fired": 10, "shots_hit": 5, "hits": map[string]int64{"asteroid": 1},
		})
		if rec.Code != http.StatusOK {
			t.Fatalf("report result: expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
	}
	aliceSeat, bobSeat := seat(alice), seat(bob)

	// クラウンはまだ選べない
	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", bob.ID), map[string]any{"icon": crownIcon})
	if rec.Code != http.StatusForbidden {
		t.Fatalf("locked crown: expected 403, got %d: %s", rec.Code, rec.Body.String())
	}

	report(aliceSeat, 300)
	report(bobSeat, 200)
	if u := getUser(alice.ID); u.HighScore != 300 || !u.CrownUnlocked {
		t.Fatalf("alice should have 300 and the crown: %+v", u)
	}
	if u := getUser(bob.ID); u.HighScore != 200 || u.CrownUnlocked {
		t.Fatalf("bob should have 200 without the crown: %+v", u)
	}

	// 同じ結果が届き直しても、低いスコアで上書きもされない
	report(bobSeat, 200)
	report(bobSeat, 50)
	if u := getUser(bob.ID); u.HighScore != 200 {
		t.Fatalf("bob's high score should stay 200: %+v", u)
	}

	// bobが抜いたらbobもクラウンを解放。aliceは解放したまま
	report(bobSeat, 500)
	if u := getUser(bob.ID); u.HighScore != 500 || !u.CrownUnlocked {
		t.Fatalf("bob should have 500 and the crown: %+v", u)
	}
	if u := getUser(alice.ID); !u.CrownUnlocked {
		t.Fatalf("alice should keep the crown: %+v", u)
	}

	rec = doJSON(t, mux, http.MethodGet, fmt.Sprintf("/api/users/%d/ranking", alice.ID), nil)
	var ranking Ranking
	if err := json.Unmarshal(rec.Body.Bytes(), &ranking); err != nil {
		t.Fatalf("decode ranking: %v", err)
	}
	if len(ranking.Daily) != 2 || ranking.Daily[0].ID != bob.ID || ranking.Daily[0].HighScore != 500 {
		t.Fatalf("unexpected daily ranking: %+v", ranking.Daily)
	}

	rec = doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", bob.ID), map[string]any{"icon": crownIcon})
	if rec.Code != http.StatusOK {
		t.Fatalf("unlocked crown: expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	// ランキングに載せない人はデイリー1位にならないので、クラウンも解放されない
	carol := newUser("carol")
	doJSON(t, mux, http.MethodPatch, fmt.Sprintf("/api/users/%d", carol.ID), map[string]any{"ranked": false})
	report(seat(carol), 9999)
	if u := getUser(carol.ID); u.HighScore != 9999 || u.CrownUnlocked {
		t.Fatalf("unranked carol should get the score but not the crown: %+v", u)
	}
}
