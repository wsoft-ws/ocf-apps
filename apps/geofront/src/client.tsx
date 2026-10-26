import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { StartClient } from "@tanstack/react-start/client";
import * as Sentry from "@sentry/react";

// TanStack Startのデフォルトclientエントリ(@tanstack/react-start/plugin/default-entry/client.tsx)を
// 上書きしているファイル。デフォルトのままだとReactのエラーバウンダリ(TanStack Routerの
// CatchBoundary)が拾ったレンダーエラーがwindow.onerrorまで伝播せず、Sentry.init()だけでは
// Bugsinkに送信されない。mcc(apps/mcc/src/main.tsx)と同様にonCaughtErrorで明示的に送る。
startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <StartClient />
    </StrictMode>,
    {
      onCaughtError: Sentry.reactErrorHandler(),
    },
  );
});
