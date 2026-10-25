package main

import (
	"log"
	"net/http"
	"os"
)

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func main() {
	tcpAddr := ":" + getenv("TCP_PORT", "5001")
	udpAddr := ":" + getenv("UDP_PORT", "5001")
	httpAddr := ":" + getenv("PORT", "8080")

	state := NewState()

	go func() {
		if err := runTCPServer(tcpAddr, state); err != nil {
			log.Fatalf("tcp server failed: %v", err)
		}
	}()

	udpConn, err := runUDPServer(udpAddr, state)
	if err != nil {
		log.Fatalf("udp server failed: %v", err)
	}
	defer udpConn.Close()

	s := &server{state: state, udp: udpConn}
	log.Printf("web ui listening on %s", httpAddr)
	if err := http.ListenAndServe(httpAddr, s.routes()); err != nil {
		log.Fatal(err)
	}
}
