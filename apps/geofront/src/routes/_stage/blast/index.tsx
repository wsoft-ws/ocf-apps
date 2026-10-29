import { createFileRoute } from "@tanstack/react-router";

import { PodSetupScreen } from "../../../components/pod/pod-setup-screen";

export const Route = createFileRoute("/_stage/blast/")({
  // ?icon=collector で、アイコン選択を「コレクター」を選んだ状態で開く(コレクションのコンプリート表示から来たとき)
  validateSearch: (search: Record<string, unknown>): { icon?: "collector" } =>
    search.icon === "collector" ? { icon: "collector" } : {},
  component: PodSetupScreen,
});
