import { context, propagation, trace } from "@opentelemetry/api";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { registerInstrumentations } from "@opentelemetry/instrumentation";
import { DocumentLoadInstrumentation } from "@opentelemetry/instrumentation-document-load";
import { FetchInstrumentation } from "@opentelemetry/instrumentation-fetch";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  ATTR_DEPLOYMENT_ENVIRONMENT_NAME,
  ATTR_SERVICE_NAME,
} from "@opentelemetry/semantic-conventions";
import {
  BatchSpanProcessor,
  StackContextManager,
  TracerProvider,
} from "@opentelemetry/sdk-trace";

// VITE_OTEL_EXPORTER_OTLP_ENDPOINTが未設定(ローカル開発・コレクター未構築時)は
// 何もしない(Sentryと同じ、DSN未設定=no-opの方針)。
//
// StackContextManagerはpromise/awaitを越えたコンテキスト追跡をしない(ponytail: 例えば
// document-loadのスパンの子としてfetchスパンがネストされず、フラットになる上限がある。
// 本格的な非同期コンテキスト追跡が必要になったら@opentelemetry/context-zoneへ上げる)。
//
// mantle(apps/mantle/otel.go)もW3C traceparentで伝播するため、/api配下への同一オリジン
// fetchはmantle側のHTTPスパンと同じトレースに繋がる。
//
// @opentelemetry/exporter-trace-otlp-httpはhttp/json固定(mantleはhttp/protobuf)。
// ブラウザ向けのprotobufパッケージは無い(http/jsonが許容範囲として指定されたため採用)。
export function setupOTel() {
  const endpoint = import.meta.env.VITE_OTEL_EXPORTER_OTLP_ENDPOINT;
  if (!endpoint) return;

  const provider = new TracerProvider({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: "geofront",
      [ATTR_DEPLOYMENT_ENVIRONMENT_NAME]: import.meta.env.VITE_SENTRY_ENVIRONMENT,
    }),
    spanProcessors: [
      new BatchSpanProcessor({ exporter: new OTLPTraceExporter({ url: `${endpoint}/v1/traces` }) }),
    ],
  });
  trace.setGlobalTracerProvider(provider);
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  context.setGlobalContextManager(new StackContextManager().enable());

  registerInstrumentations({
    instrumentations: [new FetchInstrumentation(), new DocumentLoadInstrumentation()],
  });
}
