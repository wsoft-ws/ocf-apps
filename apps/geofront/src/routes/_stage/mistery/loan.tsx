import { createFileRoute } from "@tanstack/react-router";

import { LoanScreen } from "../../../components/mistery/loan-screen";

export const Route = createFileRoute("/_stage/mistery/loan")({
  component: LoanScreen,
});
