package main

import (
	"context"
	"errors"
	"fmt"
	"os"

	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/exporters/otlp/otlpmetric/otlpmetrichttp"
	"go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracehttp"
	"go.opentelemetry.io/otel/propagation"
	sdkmetric "go.opentelemetry.io/otel/sdk/metric"
	"go.opentelemetry.io/otel/sdk/resource"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
	semconv "go.opentelemetry.io/otel/semconv/v1.43.0"
)

// OTEL_EXPORTER_OTLP_ENDPOINTが未設定のローカル開発環境ではエクスポーターを
// セットアップしない。otel.GetTracerProvider()/otel.GetMeterProvider()はデフォルトで
// no-opを返すため、otelhttp/otelpgxやmetrics.goの計装はオーバーヘッドなしで
// 素通りする(Sentryと同じ方針)。
//
// metrics.goの計器はパッケージ初期化時にグローバルMeterProviderから作るが、
// グローバルはSetMeterProvider前に作られた計器も後から本物へ委譲するため問題ない。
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
	// exporterには存在しない設定で、代わりにパッケージ選択(otlptracehttp/
	// otlpmetrichttp)で決まる)。パス(/v1/traces・/v1/metrics)は各exporterが
	// OTEL_EXPORTER_OTLP_ENDPOINTに自動で付与する。
	traceExporter, err := otlptracehttp.New(ctx)
	if err != nil {
		return nil, fmt.Errorf("create otlp trace exporter: %w", err)
	}
	metricExporter, err := otlpmetrichttp.New(ctx)
	if err != nil {
		return nil, fmt.Errorf("create otlp metric exporter: %w", err)
	}

	tp := sdktrace.NewTracerProvider(
		sdktrace.WithBatcher(traceExporter),
		sdktrace.WithResource(res),
	)
	// 送信間隔はOTEL_METRIC_EXPORT_INTERVAL(デフォルト60秒)で変えられる。
	// registerStateGauges(metrics.go)のDB集計もこの間隔で1回ずつ走る。
	mp := sdkmetric.NewMeterProvider(
		sdkmetric.WithReader(sdkmetric.NewPeriodicReader(metricExporter)),
		sdkmetric.WithResource(res),
	)
	otel.SetTracerProvider(tp)
	otel.SetMeterProvider(mp)
	otel.SetTextMapPropagator(propagation.TraceContext{})

	return func(ctx context.Context) error {
		return errors.Join(tp.Shutdown(ctx), mp.Shutdown(ctx))
	}, nil
}
