import { createFileRoute } from "@tanstack/react-router";

import { Stage } from "../components/flow/stage";

export const Route = createFileRoute("/_stage")({
  component: Stage,
});
