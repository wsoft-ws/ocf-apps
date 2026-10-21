import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import type { Tab } from "./tabs";

/**
 * 各部署アプリの共通ウィンドウ枠(タイトルバー + 本文)。
 * flushのときは本文の余白とスクロールを付けず、childrenをそのまま並べる(検索欄を固定したい台帳など)。
 */
export function AppWindow({
  title,
  action,
  flush = false,
  children,
}: {
  title: string;
  action?: ReactNode;
  flush?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="app-window" aria-label={title}>
      <div className="app-window__titlebar">
        <span className="app-window__rule" />
        <h2 className="app-window__title">{title}</h2>
        <span className="app-window__rule" />
        {action}
      </div>
      {flush ? children : <div className="app-window__body">{children}</div>}
    </section>
  );
}

/** アプリ下部のピル型タブ */
export function AppTabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  return (
    <nav className="app-tabs" aria-label={label}>
      {tabs.map((tab) => (
        <Link
          key={tab.to}
          to={tab.to}
          className="app-tabs__tab"
          activeOptions={{ exact: tab.exact ?? false }}
          activeProps={{ "aria-current": "page" }}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
