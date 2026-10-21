import { Link, useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";

import { LEDGER, type LedgerItem } from "../../data/inventory";
import { AppTabs, AppWindow } from "../app-window";
import { INVENTORY_TABS } from "../tabs";
import { Screen, ScreenBar } from "../screen";
import { ShelfArt } from "./ground-art";
import { LedgerGlyph } from "./ledger-icon";

export type LedgerFilter = "all" | "missing" | "stored";

const FILTERS: { id: LedgerFilter; label: string; match: (item: LedgerItem) => boolean }[] = [
  { id: "all", label: "すべて", match: () => true },
  { id: "missing", label: "現物なし", match: (item) => item.missing },
  { id: "stored", label: "保管中", match: (item) => !item.missing },
];

/** 品目と分類コードの一覧。絞り込みはURLの?filter=に持つ */
export function LedgerScreen({ filter }: { filter: LedgerFilter }) {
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
          <h1 className="screen-heading">コレクション台帳</h1>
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
                {f.label} {LEDGER.filter(f.match).length}
              </button>
            ))}
          </div>
        </div>
        <ul className="ledger-list">
          {items.map((item) => (
            <li key={item.no}>
              {item.detail ? (
                <Link to="/mistery/ledger/$itemNo" params={{ itemNo: item.no }} className="ledger-row">
                  <LedgerRow item={item} linked />
                </Link>
              ) : (
                <div className="ledger-row">
                  <LedgerRow item={item} />
                </div>
              )}
            </li>
          ))}
          {items.length === 0 && <li className="ledger-empty">該当する品目はありません</li>}
        </ul>
      </AppWindow>
      <AppTabs label="在庫管理端末" tabs={INVENTORY_TABS} />
    </Screen>
  );
}

function LedgerRow({ item, linked = false }: { item: LedgerItem; linked?: boolean }) {
  return (
    <>
      <span className="ledger-row__icon" data-missing={item.missing}>
        <LedgerGlyph icon={item.icon} />
      </span>
      <span className="ledger-row__text">
        <span className="ledger-row__name">{item.name}</span>
        <span className="ledger-row__code">
          No.{item.no} {item.code}
        </span>
      </span>
      {item.missing ? (
        <span className="status-pill">現物なし{linked && " ›"}</span>
      ) : (
        <span className="ledger-row__stored">保管中</span>
      )}
    </>
  );
}
