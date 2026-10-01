import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { Layout } from "./routes/Layout";
import { NewReservation } from "./routes/NewReservation";
import { ReservationDetail } from "./routes/ReservationDetail";
import { ReservationList } from "./routes/ReservationList";

const rootRoute = createRootRoute({ component: Layout });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: ReservationList,
});

const newRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/new",
  component: NewReservation,
});

const detailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reservations/$id",
  component: ReservationDetail,
});

const routeTree = rootRoute.addChildren([indexRoute, newRoute, detailRoute]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
