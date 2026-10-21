import { createFileRoute } from "@tanstack/react-router";

// 謎解き側の画面全体で、ブラウザのUI色(theme-color)を初回表示から合わせる
export const Route = createFileRoute("/_stage/mistery")({
  head: () => ({
    meta: [{ name: "theme-color", content: "#8A7B75" }],
  }),
});
