package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/getsentry/sentry-go"
	sentryhttp "github.com/getsentry/sentry-go/http"
	"go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp"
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

	otelShutdown, err := setupOTel(ctx)
	if err != nil {
		log.Fatalf("failed to set up otel: %v", err)
	}
	defer otelShutdown(context.Background())

	db, err := connectDB(ctx, databaseURL)
	if err != nil {
		log.Fatalf("failed to connect to database: %v", err)
	}
	defer db.Close()

	s := &server{db: db}
	// Repanic: trueにしないとsentryhttpがpanicを握り込んで何も書き込まずに
	// 復帰し、net/http側は暗黙の200 OKを返してしまう(失敗が握りつぶされて
	// 成功に見える)。net/http標準のpanicリカバリ(コネクションを切って
	// クライアントへは接続エラーとして見える)に戻すためrepanicする。
	sentryHandler := sentryhttp.New(sentryhttp.Options{Repanic: true})
	handler := otelhttp.NewHandler(s.routes(), "mantle")

	log.Printf("listening on :%s", port)
	if err := http.ListenAndServe(":"+port, sentryHandler.Handle(handler)); err != nil {
		log.Fatal(err)
	}
}
