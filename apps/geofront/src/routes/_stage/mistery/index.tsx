import { createFileRoute } from "@tanstack/react-router";

import { InventoryHomeScreen } from "../../../components/inventory/inventory-home-screen";

export const Route = createFileRoute("/_stage/mistery/")({
  component: InventoryHomeScreen,
});
