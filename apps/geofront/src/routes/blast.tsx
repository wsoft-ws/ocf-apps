import { createFileRoute } from "@tanstack/react-router";

import { OcfFlow } from "../components/flow/ocf-flow";

export const Route = createFileRoute("/blast")({
  component: () => <OcfFlow initialSide="orbit" />,
});
