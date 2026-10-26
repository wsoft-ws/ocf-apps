import { createFileRoute } from "@tanstack/react-router";

import { RankingScreen, type RankingView } from "../../../components/pod/ranking-screen";

const VIEWS: RankingView[] = ["all", "friends", "daily"];

export const Route = createFileRoute("/_stage/blast/ranking")({
  validateSearch: (search: Record<string, unknown>): { view?: RankingView } => {
    const view = VIEWS.find((v) => v === search.view);
    return view && view !== "all" ? { view } : {};
  },
  component: RankingRoute,
});

function RankingRoute() {
  const { view = "all" } = Route.useSearch();
  return <RankingScreen view={view} />;
}
