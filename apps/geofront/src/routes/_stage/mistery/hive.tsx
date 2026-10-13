import { createFileRoute } from "@tanstack/react-router";

import { HiveScreen } from "../../../components/inventory/hive-screen";

export const Route = createFileRoute("/_stage/mistery/hive")({
  component: HiveScreen,
});
