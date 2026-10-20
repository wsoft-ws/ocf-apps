import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";

import { AppLayout } from "@/components/layout/app-layout";
import { NewReservationPage } from "@/pages/reservations/new";
import { ReservationDetailPage } from "@/pages/reservations/detail";
import { ReservationsPage } from "@/pages/reservations/index";
import { NewUserPage } from "@/pages/users/new";
import { UserDetailPage } from "@/pages/users/detail";
import { UsersPage } from "@/pages/users/index";
import "@/index.css";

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
      { path: "/reservations/new", element: <NewReservationPage /> },
      { path: "/reservations/:id", element: <ReservationDetailPage /> },
      { path: "/users", element: <UsersPage /> },
      { path: "/users/new", element: <NewUserPage /> },
      { path: "/users/:id", element: <UserDetailPage /> },
    ],
  },
]);

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Root element was not found");
}

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
