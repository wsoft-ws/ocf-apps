import { createFileRoute } from "@tanstack/react-router";

import { LedgerScreen, type LedgerFilter } from "../../../../components/inventory/ledger-screen";

const FILTERS: LedgerFilter[] = ["all", "missing", "stored"];

export const Route = createFileRoute("/_stage/mistery/ledger/")({
  validateSearch: (search: Record<string, unknown>): { filter?: LedgerFilter } => {
    const filter = FILTERS.find((f) => f === search.filter);
    return filter && filter !== "all" ? { filter } : {};
  },
  component: LedgerRoute,
});

function LedgerRoute() {
  const { filter = "all" } = Route.useSearch();
  return <LedgerScreen filter={filter} />;
}
