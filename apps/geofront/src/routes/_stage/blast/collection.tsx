import { createFileRoute } from "@tanstack/react-router";

import { CollectionScreen } from "../../../components/pod/collection-screen";
import type { CollectionDemo } from "../../../lib/collection";

const DEMOS: (CollectionDemo | "off")[] = ["empty", "full", "off"];

export const Route = createFileRoute("/_stage/blast/collection")({
  // 開発中(pnpm dev)だけ、?demo=empty / ?demo=full で「まだ何もない」「全種回収」の見た目を確かめられる。?demo=off で元に戻す
  validateSearch: (search: Record<string, unknown>): { demo?: CollectionDemo | "off" } => {
    const demo = DEMOS.find((d) => d === search.demo);
    return demo ? { demo } : {};
  },
  component: CollectionScreen,
});
