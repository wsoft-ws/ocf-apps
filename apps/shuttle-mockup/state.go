package main

import (
	"strconv"
	"sync"
	"time"
)

type Phase string

const (
	PhaseIdle     Phase = "idle"     // セッション未作成
	PhasePrepared Phase = "prepared" // pod構成登録済み、Unityのsession_create待ち
	PhaseActive   Phase = "active"   // ゲーム中(session_ready受信済み)
	PhaseEnded    Phase = "ended"    // session_end_ack送信済み
)

type PodSlot struct {
	ID        string `json:"id"`
	WarheadID int    `json:"warheadId"`
}

type Session struct {
	SID       int       `json:"sid"`
	Pods      []PodSlot `json:"pods"`
	Phase     Phase     `json:"phase"`
	UnityAddr string    `json:"unityAddr,omitempty"` // UDP送信先 host:port
	Result    any       `json:"result,omitempty"`    // 最後に受信したsession_end
}

type LogEntry struct {
	Time string `json:"time"`
	Dir  string `json:"dir"` // tcp-recv | tcp-send | udp-send
	Body string `json:"body"`
}

type State struct {
	mu      sync.Mutex
	session *Session
	seq     map[string]int // podID -> 直前に使ったseq
	shotID  int
	log     []LogEntry
}

func NewState() *State {
	return &State{seq: map[string]int{}}
}

const logCap = 200

func (s *State) appendLog(dir, body string) {
	s.log = append(s.log, LogEntry{Time: time.Now().Format(time.RFC3339), Dir: dir, Body: body})
	if len(s.log) > logCap {
		s.log = s.log[len(s.log)-logCap:]
	}
}

// Prepare はWeb UIからの「セッション作成」。Unityのsession_create待ち状態にする。
func (s *State) Prepare(sid int, pods []PodSlot) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.session = &Session{SID: sid, Pods: pods, Phase: PhasePrepared}
	s.seq = map[string]int{}
	s.shotID = 0
	s.appendLog("info", "session prepared (ui): sid="+strconv.Itoa(sid))
}

func (s *State) findPod(podID string) *PodSlot {
	if s.session == nil {
		return nil
	}
	for i := range s.session.Pods {
		if s.session.Pods[i].ID == podID {
			return &s.session.Pods[i]
		}
	}
	return nil
}

func (s *State) nextSeq(podID string) int {
	s.seq[podID]++
	return s.seq[podID]
}

func (s *State) nextShotID() int {
	s.shotID++
	return s.shotID
}

// Snapshot はWeb UI表示用の現在状態のコピーを返す。
type Snapshot struct {
	Session *Session   `json:"session"`
	Log     []LogEntry `json:"log"`
}

func (s *State) Snapshot() Snapshot {
	s.mu.Lock()
	defer s.mu.Unlock()
	logCopy := make([]LogEntry, len(s.log))
	copy(logCopy, s.log)
	var sess *Session
	if s.session != nil {
		c := *s.session
		sess = &c
	}
	return Snapshot{Session: sess, Log: logCopy}
}
