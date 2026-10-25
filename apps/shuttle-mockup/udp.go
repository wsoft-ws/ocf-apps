package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net"
)

// shuttleはUDP/5001を自分のポートとして持つ(仕様書通り)。
// 送信(aim/shot)も受信待ち受けも同じソケットを使う。

func runUDPServer(addr string, state *State) (*net.UDPConn, error) {
	udpAddr, err := net.ResolveUDPAddr("udp", addr)
	if err != nil {
		return nil, err
	}
	conn, err := net.ListenUDP("udp", udpAddr)
	if err != nil {
		return nil, err
	}
	log.Printf("udp listening on %s", addr)

	go func() {
		buf := make([]byte, 4096)
		for {
			n, from, err := conn.ReadFromUDP(buf)
			if err != nil {
				return // Close()されたら終了
			}
			state.appendLog("udp-recv", fmt.Sprintf("from %s: %s", from, string(buf[:n])))
		}
	}()

	return conn, nil
}

// sendUDP はaim/shotメッセージを現在のセッションのUnityアドレスへ1発送る。
func sendUDP(conn *net.UDPConn, state *State, v any) error {
	state.mu.Lock()
	sess := state.session
	state.mu.Unlock()
	if sess == nil || sess.UnityAddr == "" {
		return fmt.Errorf("unity address unknown (session_createをまだ受信していません)")
	}

	addr, err := net.ResolveUDPAddr("udp", sess.UnityAddr)
	if err != nil {
		return err
	}
	b, err := json.Marshal(v)
	if err != nil {
		return err
	}
	if _, err := conn.WriteTo(append(b, '\n'), addr); err != nil {
		return err
	}

	state.appendLog("udp-send", string(b))
	return nil
}
