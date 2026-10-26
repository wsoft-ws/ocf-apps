package main

import (
	"embed"
	"encoding/json"
	"io/fs"
	"log"
	"net"
	"net/http"
)

//go:embed static
var staticFiles embed.FS

type server struct {
	state *State
	udp   *net.UDPConn
}

func (s *server) routes() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/state", s.getState)
	mux.HandleFunc("POST /api/session", s.createSession)
	mux.HandleFunc("POST /api/pods/{id}/aim", s.aim)
	mux.HandleFunc("POST /api/pods/{id}/shot", s.shot)

	sub, err := fs.Sub(staticFiles, "static")
	if err != nil {
		log.Fatal(err)
	}
	mux.Handle("/", http.FileServerFS(sub))
	return mux
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func (s *server) getState(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, s.state.Snapshot())
}

func (s *server) createSession(w http.ResponseWriter, r *http.Request) {
	var req struct {
		SID  int       `json:"sid"`
		Pods []PodSlot `json:"pods"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if len(req.Pods) < 1 || len(req.Pods) > 3 {
		writeError(w, http.StatusBadRequest, "pods must be 1 to 3")
		return
	}
	s.state.Prepare(req.SID, req.Pods)
	writeJSON(w, http.StatusOK, s.state.Snapshot())
}

func (s *server) aim(w http.ResponseWriter, r *http.Request) {
	s.sendPodEvent(w, r, "aim")
}

func (s *server) shot(w http.ResponseWriter, r *http.Request) {
	s.sendPodEvent(w, r, "shot")
}

func (s *server) sendPodEvent(w http.ResponseWriter, r *http.Request, kind string) {
	podID := r.PathValue("id")

	var req struct {
		X      float64 `json:"x"`
		Y      float64 `json:"y"`
		Screen string  `json:"screen"`
		Valid  bool    `json:"valid"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}

	s.state.mu.Lock()
	sess := s.state.session
	pod := s.state.findPod(podID)
	if sess == nil || sess.Phase != PhaseActive || pod == nil {
		s.state.mu.Unlock()
		writeError(w, http.StatusConflict, "session is not active, or unknown pod id")
		return
	}
	seq := s.state.nextSeq(podID)
	msg := map[string]any{
		"type":   kind,
		"sid":    sess.SID,
		"podId":  podID,
		"seq":    seq,
		"valid":  req.Valid,
		"x":      req.X,
		"y":      req.Y,
		"screen": req.Screen,
	}
	if kind == "shot" {
		msg["shotId"] = s.state.nextShotID()
	}
	s.state.mu.Unlock()

	if err := sendUDP(s.udp, s.state, msg); err != nil {
		writeError(w, http.StatusBadGateway, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, msg)
}
