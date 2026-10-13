import { createFileRoute } from "@tanstack/react-router";

// シューティング側の画面全体で、ブラウザのUI色(theme-color)を初回表示から合わせる
export const Route = createFileRoute("/_stage/blast")({
  head: () => ({
    meta: [{ name: "theme-color", content: "#161C31" }],
  }),
});
