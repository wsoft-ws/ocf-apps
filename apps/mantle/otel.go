package main

import (
	"context"
	"fmt"
	"os"

	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracehttp"
	"go.opentelemetry.io/otel/propagation"
	"go.opentelemetry.io/otel/sdk/resource"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
	semconv "go.opentelemetry.io/otel/semconv/v1.43.0"
)

// OTEL_EXPORTER_OTLP_ENDPOINTが未設定のローカル開発環境ではエクスポーターを
// セットアップしない。otel.GetTracerProvider()はデフォルトでno-opを返すため、
// otelhttp/otelpgxの計装はオーバーヘッドなしで素通りする(Sentryと同じ方針)。
func setupOTel(ctx context.Context) (shutdown func(context.Context) error, err error) {
	if os.Getenv("OTEL_EXPORTER_OTLP_ENDPOINT") == "" {
		return func(context.Context) error { return nil }, nil
	}

	res, err := resource.Merge(resource.Default(), resource.NewSchemaless(
		semconv.ServiceName("mantle"),
		semconv.DeploymentEnvironmentNameKey.String(os.Getenv("SENTRY_ENVIRONMENT")),
	))
	if err != nil {
		return nil, fmt.Errorf("build otel resource: %w", err)
	}

	// エンドポイントはhttp/protobuf固定(OTEL_EXPORTER_OTLP_PROTOCOLはGoのOTLP
	// exporterには存在しない設定で、代わりにパッケージ選択(otlptracehttp)で決まる)。
	exporter, err := otlptracehttp.New(ctx)
	if err != nil {
		return nil, fmt.Errorf("create otlp exporter: %w", err)
	}

	tp := sdktrace.NewTracerProvider(
		sdktrace.WithBatcher(exporter),
		sdktrace.WithResource(res),
	)
	otel.SetTracerProvider(tp)
	otel.SetTextMapPropagator(propagation.TraceContext{})

	return tp.Shutdown, nil
}
