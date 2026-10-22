import { Link } from "@tanstack/react-router";

import type { LedgerItem } from "../../data/inventory";
import { AppTabs, AppWindow } from "../app-window";
import { ArrowIcon, Screen } from "../screen";
import { INVENTORY_TABS } from "../tabs";
import { EmptyPedestalArt } from "./ground-art";
import { Stamp } from "./stamp";

/** 台帳詳細。台帳からたどった品目の分類・管理番号・保管場所と、照合のきろく */
export function ItemScreen({ item }: { item: LedgerItem & { detail: NonNullable<LedgerItem["detail"]> } }) {
  const { detail } = item;
  const facts = [
    { label: "分類コード", value: item.code },
    { label: "管理番号", value: detail.controlNo },
    { label: "入庫日", value: detail.receivedAt },
    { label: "保管", value: detail.storage },
  ];

  return (
    <Screen
      headHeight={270}
      overlap={48}
      art={<EmptyPedestalArt />}
      head={
        <div className="screen-bar">
          <Link to="/mistery/ledger" className="back-button">
            <ArrowIcon direction="left" />
            台帳
          </Link>
          <span className="screen-no">No.{item.no}</span>
        </div>
      }
    >
      <AppWindow title="台帳詳細.app">
        <div className="item-title">
          <span className="stack">
            <h1 className="item-title__name">{item.name}</h1>
            <span className="item-title__lead">{detail.lead}</span>
          </span>
          {item.missing && <Stamp kind="missing" date={item.stampedAt} size="lg" />}
        </div>
        <p className="item-description">{detail.description}</p>
        <dl className="fact-grid">
          {facts.map((f) => (
            <div key={f.label} className="fact">
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
        <section className="check-log" aria-labelledby="check-log-title">
          <h2 id="check-log-title" className="check-log__title">
            照合のきろく
          </h2>
          <ol className="check-log__list">
            {detail.checks.map((c) => (
              <li key={`${c.date}-${c.title}`} className="check-log__row">
                <span className="check-log__date">{c.date}</span>
                <span className="check-log__text">
                  <span className="check-log__event">{c.title}</span>
                  <span className="check-log__note">{c.note}</span>
                </span>
                <Stamp kind={c.stamp} date={c.date} size="sm" />
              </li>
            ))}
          </ol>
        </section>
      </AppWindow>
      <AppTabs label="在庫管理端末" tabs={INVENTORY_TABS} />
    </Screen>
  );
}
