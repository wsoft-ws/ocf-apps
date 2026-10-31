import { createFileRoute } from "@tanstack/react-router";

import { MapScreen } from "../../../components/mistery/map-screen";

export const Route = createFileRoute("/_stage/mistery/map")({
  component: MapScreen,
});
