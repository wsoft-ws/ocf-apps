package main

import (
	"bufio"
	"encoding/json"
	"log"
	"net"
	"os"
	"strconv"
)

// unityUDPPort は、TCP接続してきたUnityのIPに対してUDP(aim/shot)を送る際のポート。
// 実機では同じ5001番を双方が使う想定だが、ローカル検証用にUNITY_UDP_PORTで上書きできる。
func unityUDPPort() string {
	if v := os.Getenv("UNITY_UDP_PORT"); v != "" {
		return v
	}
	return "5001"
}

func runTCPServer(addr string, state *State) error {
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		return err
	}
	log.Printf("tcp listening on %s", addr)
	for {
		conn, err := ln.Accept()
		if err != nil {
			log.Printf("tcp accept error: %v", err)
			continue
		}
		go handleTCPConn(conn, state)
	}
}

type tcpEnvelope struct {
	Type    string          `json:"type"`
	SID     int             `json:"sid"`
	Success bool            `json:"success"`
	Reason  string          `json:"reason"`
	Pods    json.RawMessage `json:"pods"`
}

func handleTCPConn(conn net.Conn, state *State) {
	defer conn.Close()
	remoteHost, _, _ := net.SplitHostPort(conn.RemoteAddr().String())
	log.Printf("tcp connected: %s", conn.RemoteAddr())

	enc := json.NewEncoder(conn)
	scanner := bufio.NewScanner(conn)
	for scanner.Scan() {
		line := scanner.Bytes()
		if len(line) == 0 {
			continue
		}
		state.appendLog("tcp-recv", string(line))

		var msg tcpEnvelope
		if err := json.Unmarshal(line, &msg); err != nil {
			log.Printf("tcp invalid json: %v", err)
			continue
		}

		switch msg.Type {
		case "session_create":
			handleSessionCreate(state, msg.SID, remoteHost, enc)
		case "session_ready":
			handleSessionReady(state, msg.SID, msg.Success)
		case "session_end":
			handleSessionEnd(state, msg.SID, msg.Reason, msg.Pods, enc)
		default:
			log.Printf("tcp unknown type: %s", msg.Type)
		}
	}
}

func handleSessionCreate(state *State, sid int, remoteHost string, enc *json.Encoder) {
	state.mu.Lock()
	var pods []PodSlot
	if state.session != nil {
		if state.session.SID != sid {
			log.Printf("session_create sid=%d does not match prepared sid=%d, replying with prepared pods anyway", sid, state.session.SID)
		}
		pods = state.session.Pods
		state.session.UnityAddr = net.JoinHostPort(remoteHost, unityUDPPort())
	}
	state.mu.Unlock()

	reply := map[string]any{
		"type":    "session_prepare",
		"sid":     sid,
		"pods":    pods,
		"success": true,
	}
	sendTCP(state, enc, reply)
}

func handleSessionReady(state *State, sid int, success bool) {
	state.mu.Lock()
	defer state.mu.Unlock()
	if state.session == nil || state.session.SID != sid {
		log.Printf("session_ready for unknown sid=%d", sid)
		return
	}
	if success {
		state.session.Phase = PhaseActive
		state.appendLog("info", "session active: sid="+strconv.Itoa(sid))
	}
}

func handleSessionEnd(state *State, sid int, reason string, pods json.RawMessage, enc *json.Encoder) {
	state.mu.Lock()
	if state.session != nil && state.session.SID == sid {
		state.session.Phase = PhaseEnded
		var result any
		_ = json.Unmarshal(pods, &result)
		state.session.Result = result
	}
	state.appendLog("info", "mantleへ結果登録(mock): reason="+reason)
	state.mu.Unlock()

	reply := map[string]any{
		"type":    "session_end_ack",
		"sid":     sid,
		"success": true,
	}
	sendTCP(state, enc, reply)
}

func sendTCP(state *State, enc *json.Encoder, v any) {
	b, _ := json.Marshal(v)
	state.appendLog("tcp-send", string(b))
	if err := enc.Encode(v); err != nil {
		log.Printf("tcp write error: %v", err)
	}
}
