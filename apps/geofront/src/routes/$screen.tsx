import { createFileRoute } from "@tanstack/react-router";

import { OcfFlow } from "../components/flow/ocf-flow";

type Screen = "mistery" | "blast";

const THEME_COLOR: Record<Screen, string> = {
  mistery: "#8A7B75",
  blast: "#161C31",
};

export const Route = createFileRoute("/$screen")({
  params: {
    parse: (raw): { screen: Screen } | false =>
      raw.screen === "mistery" || raw.screen === "blast" ? { screen: raw.screen } : false,
  },
  head: ({ params }) => ({
    meta: [{ name: "theme-color", content: THEME_COLOR[params.screen] }],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { screen } = Route.useParams();
  return <OcfFlow screen={screen} />;
}
