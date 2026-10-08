import type { ReactNode } from "react";

/** 各部署アプリの共通ウィンドウ枠(タイトルバー + スクロールする本文) */
export function AppWindow({ title, code, children }: { title: string; code?: string; children: ReactNode }) {
  return (
    <section className="app-window" aria-label={title}>
      <div className="app-window__titlebar">
        <span className="app-window__rule" />
        <h2 className="app-window__title">{title}</h2>
        {code && <span className="app-window__code">{code}</span>}
        <span className="app-window__rule" />
      </div>
      <div className="app-window__body">{children}</div>
    </section>
  );
}

/**
 * アプリ下部のピル型タブ。今はホームしか画面がないので、他のタブは準備中として押せない状態にしている。
 */
export function AppTabs({ label, tabs }: { label: string; tabs: string[] }) {
  return (
    <nav className="app-tabs" aria-label={label}>
      {tabs.map((tab, i) =>
        i === 0 ? (
          <button key={tab} type="button" className="app-tabs__tab" aria-current="page">
            {tab}
          </button>
        ) : (
          <button key={tab} type="button" className="app-tabs__tab" aria-disabled="true" title="準備中">
            {tab}
          </button>
        ),
      )}
    </nav>
  );
}
