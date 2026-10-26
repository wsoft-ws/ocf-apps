import { Link, getRouteApi, useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";

import { LEDGER, LEDGER_TOTAL, MISSING_COUNT, STORED_COUNT, type LedgerItem } from "../../data/inventory";
import { AppTabs, AppWindow } from "../app-window";
import { Screen, ScreenBar } from "../screen";
import { INVENTORY_TABS } from "../tabs";
import { ShelfArt } from "./ground-art";
import { LedgerGlyph } from "./ledger-icon";
import { Stamp } from "./stamp";

export type LedgerFilter = "all" | "missing" | "stored";

const FILTERS: { id: LedgerFilter; label: string; total: number; match: (item: LedgerItem) => boolean }[] = [
  { id: "all", label: "すべて", total: LEDGER_TOTAL, match: () => true },
  { id: "missing", label: "現物なし", total: MISSING_COUNT, match: (item) => item.missing },
  { id: "stored", label: "保管中", total: STORED_COUNT, match: (item) => !item.missing },
];

/** 品目と分類コードの一覧。絞り込みはURLの?filter=に持つ */
const routeApi = getRouteApi("/_stage/mistery/ledger/");

export function LedgerScreen() {
  const { filter = "all" } = routeApi.useSearch();
  const navigate = useNavigate();
  const searchId = useId();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const active = FILTERS.find((f) => f.id === filter) ?? FILTERS[0];
  const items = LEDGER.filter(
    (item) => active.match(item) && (!q || item.name.toLowerCase().includes(q) || item.code.toLowerCase().includes(q)),
  );

  return (
    <Screen
      headHeight={230}
      overlap={30}
      art={<ShelfArt />}
      head={
        <>
          <ScreenBar />
          <h1 className="screen-heading screen-heading--tight">コレクション台帳</h1>
          <span className="screen-progress">
            <span className="screen-count screen-count--sub">
              {STORED_COUNT}
              <span className="screen-count__total"> / {LEDGER_TOTAL}</span>
            </span>
            <span className="screen-progress__label">照合済</span>
          </span>
          <span
            className="ledger-meter"
            role="progressbar"
            aria-label="照合済の品目"
            aria-valuenow={STORED_COUNT}
            aria-valuemax={LEDGER_TOTAL}
          >
            <span style={{ width: `${(STORED_COUNT / LEDGER_TOTAL) * 100}%` }} />
          </span>
        </>
      }
    >
      <AppWindow title="台帳.app" flush>
        <div className="ledger-tools">
          <div className="search-field">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" fill="#E9E1D8" />
              <circle cx="10.5" cy="10.5" r="3.5" fill="#FFFFFF" />
              <rect x="15" y="15" width="3.5" height="8" rx="1.75" transform="rotate(-45 16.75 19)" fill="#3E3836" />
            </svg>
            <label htmlFor={searchId} className="visually-hidden">
              品名・分類コードで検索
            </label>
            <input
              id={searchId}
              type="search"
              placeholder="品名・分類コード（PROP-07）"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="filter-chips" role="group" aria-label="保管状況で絞り込む">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className="filter-chip"
                data-kind={f.id}
                aria-pressed={f.id === active.id}
                onClick={() => navigate({ to: "/mistery/ledger", search: { filter: f.id }, replace: true })}
              >
                {f.label} {f.total}
              </button>
            ))}
          </div>
        </div>
        <div className="ledger-columns" aria-hidden="true">
          <span>品目</span>
          <span>照合印</span>
        </div>
        <ul className="ledger-list">
          {items.map((item) => (
            <li key={item.no}>
              {item.detail ? (
                <Link to="/mistery/ledger/$itemNo" params={{ itemNo: item.no }} className="ledger-row">
                  <LedgerRow item={item} />
                  <svg
                    className="ledger-row__chevron"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              ) : (
                <div className="ledger-row">
                  <LedgerRow item={item} />
                </div>
              )}
            </li>
          ))}
          <li className="ledger-footer">
            {active.total}件中 {items.length}件を表示
          </li>
        </ul>
      </AppWindow>
      <AppTabs label="在庫管理端末" tabs={INVENTORY_TABS} />
    </Screen>
  );
}

function LedgerRow({ item }: { item: LedgerItem }) {
  return (
    <>
      <span className="ledger-row__icon" data-missing={item.missing}>
        <LedgerGlyph icon={item.icon} />
      </span>
      <span className="ledger-row__text">
        <span className="ledger-row__name">{item.name}</span>
        <span className="ledger-row__code">
          No.{item.no} · {item.code}
        </span>
      </span>
      <Stamp kind={item.missing ? "missing" : "checked"} date={item.stampedAt} size="md" />
    </>
  );
}
