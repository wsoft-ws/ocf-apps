import { createFileRoute } from "@tanstack/react-router";

import { ItemsScreen } from "../../../components/mistery/items-screen";

export const Route = createFileRoute("/_stage/mistery/items")({
  component: ItemsScreen,
});
