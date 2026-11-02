import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import * as Sentry from "@sentry/react";

import { routeTree } from "./routeTree.gen";
import { setupOTel, trackEvent } from "./otel";

// router.tsxはclient/serverバンドル両方にisomorphicに含まれるため、ブラウザでのみ
// 初期化する。DSNはビルド時にVITE_SENTRY_DSNとして埋め込まれる(apps/geofront/Dockerfile)。
// ponytail: SSR側(Nodeサーバープロセス)のエラーは送っていない。公式の
// @sentry/tanstackstart-reactはまだbetaでエントリポイントの再構成が必要なため見送った。
// 必要になったら導入する。
// DSNはgeofront/mcc/mantleでstg/prod共通の1つを使うため、environment/appタグで
// Bugsink上の送信元を識別する。
if (typeof window !== "undefined") {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    environment: import.meta.env.VITE_SENTRY_ENVIRONMENT,
    initialScope: {
      tags: { app: "geofront" },
    },
  });
  setupOTel();
}

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: "intent",
  });
  // SPA内の画面遷移はdocument-loadの計装では取れないため、遷移ごとに1件送る
  // (謎解き・シューティングのどの画面がどれだけ見られたか)。
  if (typeof window !== "undefined") {
    // 数字だけのパス要素(予約IDなど)は種類を増やさないよう:idにまとめる
    const route = (path: string) => path.replace(/\/\d+(?=\/|$)/g, "/:id");
    router.subscribe("onResolved", (e) => {
      trackEvent("geofront.page_view", {
        "ocf.page.route": route(e.toLocation.pathname),
        "ocf.page.from": e.fromLocation ? route(e.fromLocation.pathname) : "",
      });
    });
  }
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
