package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/getsentry/sentry-go"
	sentryhttp "github.com/getsentry/sentry-go/http"
)

func main() {
	// SENTRY_DSNが未設定だとsentry-goはno-opとして動く(呼び出し自体は失敗しない)。
	// ローカル開発ではDSN未設定が正しい状態なので必須チェックはしない。
	// DSNはgeofront/mcc/mantleでstg/prod共通の1つを使うため、environment/appタグで
	// Bugsink上の送信元を識別する。
	if err := sentry.Init(sentry.ClientOptions{
		Dsn:         os.Getenv("SENTRY_DSN"),
		Environment: os.Getenv("SENTRY_ENVIRONMENT"),
	}); err != nil {
		log.Fatalf("failed to init sentry: %v", err)
	}
	sentry.ConfigureScope(func(scope *sentry.Scope) {
		scope.SetTag("app", "mantle")
	})
	defer sentry.Flush(2 * time.Second)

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
	sentryHandler := sentryhttp.New(sentryhttp.Options{})

	log.Printf("listening on :%s", port)
	if err := http.ListenAndServe(":"+port, sentryHandler.Handle(s.routes())); err != nil {
		log.Fatal(err)
	}
}
