import { createFileRoute } from "@tanstack/react-router";

import { OcfFlow } from "../components/flow/ocf-flow";

export const Route = createFileRoute("/mistery")({
  component: () => <OcfFlow initialSide="ground" />,
});
