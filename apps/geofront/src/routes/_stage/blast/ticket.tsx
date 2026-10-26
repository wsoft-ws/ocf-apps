import { createFileRoute } from "@tanstack/react-router";

import { WelcomeScreen } from "../../../components/pod/welcome-screen";

export const Route = createFileRoute("/_stage/blast/ticket")({
  component: WelcomeScreen,
});
