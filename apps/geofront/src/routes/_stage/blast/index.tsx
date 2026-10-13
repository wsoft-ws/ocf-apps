import { createFileRoute } from "@tanstack/react-router";

import { PodSetupScreen } from "../../../components/pod/pod-setup-screen";

export const Route = createFileRoute("/_stage/blast/")({
  component: PodSetupScreen,
});
