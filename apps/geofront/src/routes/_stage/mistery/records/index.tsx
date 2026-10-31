import { createFileRoute } from "@tanstack/react-router";

import { RecordsScreen } from "../../../../components/mistery/records-screen";

export const Route = createFileRoute("/_stage/mistery/records/")({
  component: RecordsScreen,
});
