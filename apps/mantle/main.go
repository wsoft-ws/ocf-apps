package main

import (
	"context"
	"log"
	"net/http"
	"os"
)

func main() {
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		log.Fatal("DATABASE_URL is required")
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "80"
	}

	ctx := context.Background()
	db, err := connectDB(ctx, databaseURL)
	if err != nil {
		log.Fatalf("failed to connect to database: %v", err)
	}
	defer db.Close()

	s := &server{db: db}

	log.Printf("listening on :%s", port)
	if err := http.ListenAndServe(":"+port, withCORS(s.routes())); err != nil {
		log.Fatal(err)
	}
}

// mcc(apps/mcc)がブラウザから別オリジンで直接叩くため、CORSを許可する。
// APIに認証はなく誰でも直接叩ける前提なので、オリジン制限に意味はない。
func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}
