import { createFileRoute } from "@tanstack/react-router";

import { CollectionScreen } from "../../../components/pod/collection-screen";

export const Route = createFileRoute("/_stage/blast/collection")({
  component: CollectionScreen,
});
