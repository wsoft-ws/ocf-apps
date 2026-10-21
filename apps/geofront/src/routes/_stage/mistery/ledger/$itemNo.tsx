import { createFileRoute, redirect } from "@tanstack/react-router";

import { ItemScreen } from "../../../../components/inventory/item-screen";
import { LEDGER } from "../../../../data/inventory";

export const Route = createFileRoute("/_stage/mistery/ledger/$itemNo")({
  loader: ({ params }) => {
    const item = LEDGER.find((i) => i.no === params.itemNo);
    // 詳細ページがない品目は台帳の一覧に戻す
    if (!item?.detail) throw redirect({ to: "/mistery/ledger" });
    return { ...item, detail: item.detail };
  },
  component: ItemRoute,
});

function ItemRoute() {
  return <ItemScreen item={Route.useLoaderData()} />;
}
