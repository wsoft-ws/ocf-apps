import { createFileRoute } from "@tanstack/react-router";

import { EndingScreen } from "../../../components/mistery/ending-screen";

export const Route = createFileRoute("/_stage/mistery/quarantine")({
  component: EndingScreen,
});
