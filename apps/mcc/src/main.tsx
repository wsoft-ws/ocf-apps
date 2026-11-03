import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import * as Sentry from "@sentry/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";

import { AppLayout } from "@/components/layout/app-layout";
import { DashboardPage } from "@/pages/dashboard/index";
import { MisteryPage } from "@/pages/mistery/index";
import { MonitorPage } from "@/pages/monitor/index";
import { ResultMonitorPage } from "@/pages/monitor/result";
import { RankingPage } from "@/pages/ranking/index";
import { NewReservationPage } from "@/pages/reservations/new";
import { ReservationDetailPage } from "@/pages/reservations/detail";
import { ReservationsPage } from "@/pages/reservations/index";
import { NewUserPage } from "@/pages/users/new";
import { UserDetailPage } from "@/pages/users/detail";
import { UsersPage } from "@/pages/users/index";
import "@/index.css";

// DSNはビルド時にVITE_SENTRY_DSNとして埋め込まれる(apps/mcc/Dockerfile)。
// geofront/mcc/mantleでstg/prod共通の1つを使うため、environment/appタグで
// Bugsink上の送信元を識別する。
Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  environment: import.meta.env.VITE_SENTRY_ENVIRONMENT,
  initialScope: {
    tags: { app: "mcc" },
  },
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { path: "/", element: <ReservationsPage /> },
      { path: "/dashboard", element: <DashboardPage /> },
      { path: "/mistery", element: <MisteryPage /> },
      { path: "/reservations/new", element: <NewReservationPage /> },
      { path: "/reservations/:id", element: <ReservationDetailPage /> },
      { path: "/users", element: <UsersPage /> },
      { path: "/users/new", element: <NewUserPage /> },
      { path: "/users/:id", element: <UserDetailPage /> },
      { path: "/ranking", element: <RankingPage /> },
    ],
  },
  // /-/ 以下は会場モニターなど、管理画面の枠を付けずに全画面で出すページ
  { path: "/-/ranking", element: <ResultMonitorPage /> },
  // 会場に常設するモニターはサイドバーなしの全画面で出す。
  { path: "/monitor", element: <MonitorPage /> },
  // シューティングを終えたグループのスコアリザルト(会場モニター用、全画面)。
  { path: "/monitor/result", element: <ResultMonitorPage /> },
]);

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Root element was not found");
}

createRoot(rootElement, {
  // react-router(createBrowserRouter)の既定のエラーバウンダリが拾う
  // レンダーエラーはSentry.init単体では送信されないため、Reactのcaught
  // error経路からも明示的に送る。
  onCaughtError: Sentry.reactErrorHandler(),
}).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
