import { createFileRoute } from "@tanstack/react-router";

import { ShiftScreen } from "../../../components/mistery/shift-screen";

export const Route = createFileRoute("/_stage/mistery/shift")({
  component: ShiftScreen,
});
