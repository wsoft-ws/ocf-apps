import { createFileRoute } from "@tanstack/react-router";

import { MissionScreen } from "../../../components/pod/mission-screen";

export const Route = createFileRoute("/_stage/blast/mission")({
  component: MissionScreen,
});
