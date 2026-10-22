import { createFileRoute } from "@tanstack/react-router";

import { RankingScreen } from "../../../components/pod/ranking-screen";

export const Route = createFileRoute("/_stage/blast/ranking")({
  component: RankingScreen,
});
