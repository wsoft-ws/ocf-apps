import { useId } from "react";

import { usePodSettings, type WarheadId } from "../../data/pod-settings";
import { AppTabs, AppWindow } from "../app-window";
import { POD_TABS } from "../tabs";
import { DeptChip, Screen, ScreenBar } from "../screen";

const WARHEADS: { id: WarheadId; name: string; effect: string }[] = [
  { id: "heavy", name: "Heavy", effect: "高ダメージ" },
  { id: "spread", name: "Spread", effect: "広範囲" },
  { id: "linear", name: "Linear", effect: "貫通" },
  { id: "magnetic", name: "Magnetic", effect: "回転停止" },
];

/** シューティング側(人事部)のホーム。Pod設定.app */
export function PodSetupScreen() {
  const nameId = useId();
  const [settings, update] = usePodSettings();

  return (
    <Screen
      headHeight={290}
      overlap={64}
      head={
        <>
          <ScreenBar />
          <h1 className="screen-title">Pod No.16</h1>
          <DeptChip />
        </>
      }
    >
      <AppWindow title="Pod設定.app">
        <div className="pod-profile">
          <label htmlFor={nameId} className="pod-name">
            <span className="field-label">なまえ</span>
            <input
              id={nameId}
              type="text"
              className="pod-name__input"
              placeholder="あなたの名前"
              value={settings.name}
              onChange={(e) => update({ name: e.target.value })}
            />
          </label>
          <div className="pod-rank">
            <span className="field-label" aria-hidden="true">
              ランキング
            </span>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={settings.ranked}
              aria-label="ランキングに掲載する"
              onClick={() => update({ ranked: !settings.ranked })}
            >
              <span className="switch__knob" />
            </button>
          </div>
        </div>

        <span className="field-label">特殊弾頭</span>
        <div className="warheads">
          {WARHEADS.map((w) => (
            <button
              key={w.id}
              type="button"
              className="warhead"
              aria-pressed={w.id === settings.warhead}
              onClick={() => update({ warhead: w.id })}
            >
              <span className="warhead__badge">
                <WarheadIcon id={w.id} />
              </span>
              <span className="warhead__name">{w.name}</span>
              <span className="warhead__effect">{w.effect}</span>
            </button>
          ))}
        </div>
      </AppWindow>
      <AppTabs label="Pod設定" tabs={POD_TABS} />
    </Screen>
  );
}

function WarheadIcon({ id }: { id: WarheadId }) {
  switch (id) {
    case "heavy":
      return (
        <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
          <rect x="4" y="22" width="14" height="3" rx="1.5" fill="#8C9BC0" />
          <rect x="2" y="30" width="18" height="3" rx="1.5" fill="#8C9BC0" />
          <rect x="6" y="38" width="12" height="3" rx="1.5" fill="#8C9BC0" />
          <circle cx="38" cy="32" r="18" fill="#2B3550" />
          <circle cx="32" cy="26" r="6" fill="#5B6B93" />
          <circle cx="45" cy="40" r="3" fill="#F2B79A" />
        </svg>
      );
    case "spread":
      return (
        <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
          <path
            d="M10 32 L44 12 M10 32 L52 26 M10 32 L52 40 M10 32 L44 54"
            stroke="#8C9BC0"
            strokeWidth="2"
            strokeDasharray="2 4"
          />
          <circle cx="10" cy="32" r="5" fill="#2B3550" />
          <circle cx="44" cy="12" r="6" fill="#5B6B93" />
          <circle cx="52" cy="26" r="6" fill="#2B3550" />
          <circle cx="52" cy="40" r="6" fill="#5B6B93" />
          <circle cx="44" cy="54" r="6" fill="#2B3550" />
        </svg>
      );
    case "linear":
      return (
        <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
          <polygon points="16,18 28,13 33,25 25,34 14,30" fill="#5B6B93" />
          <polygon points="38,31 50,27 55,39 47,48 36,44" fill="#2B3550" />
          <rect x="2" y="29" width="60" height="5" rx="2.5" fill="#F2B79A" />
        </svg>
      );
    case "magnetic":
      return (
        <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M16 8 h10 v22 a6 6 0 0 0 12 0 V8 h10 v22 a16 16 0 0 1 -32 0 z" fill="#2B3550" />
          <rect x="16" y="8" width="10" height="7" fill="#F2B79A" />
          <rect x="38" y="8" width="10" height="7" fill="#F2B79A" />
          <path d="M8 52 a26 8 0 0 0 48 0" stroke="#8C9BC0" strokeWidth="3" fill="none" />
        </svg>
      );
  }
}
