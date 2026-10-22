import { useEffect, useId, useRef, useState } from "react";

import { usePodSettings, type WarheadId } from "../../data/pod-settings";
import { ensureUser, rememberUser, updateNickname, updatePodSettings } from "../../lib/current-user";
import { AppTabs, AppWindow } from "../app-window";
import { POD_TABS } from "../tabs";
import { DeptChip, Screen, ScreenBar } from "../screen";

const WARHEADS: { id: WarheadId; name: string; effect: string }[] = [
  { id: "heavy", name: "Heavy", effect: "高ダメージ" },
  { id: "spread", name: "Spread", effect: "広範囲" },
  { id: "linear", name: "Linear", effect: "貫通" },
  { id: "magnetic", name: "Magnetic", effect: "回転停止" },
];

type RegistrationStatus = "loading" | "failed" | "ready";

/** シューティング側(人事部)のホーム。Pod設定.app */
export function PodSetupScreen() {
  const nameId = useId();
  const [settings, update] = usePodSettings();
  const [userId, setUserId] = useState<number | null>(null);
  const [savedNickname, setSavedNickname] = useState("");
  const [registrationStatus, setRegistrationStatus] = useState<RegistrationStatus>("loading");
  const [nicknameError, setNicknameError] = useState(false);
  const nicknameRequest = useRef(0);
  const nicknameUpdateQueue = useRef(Promise.resolve());

  function applyUser(user: Awaited<ReturnType<typeof ensureUser>>) {
    setUserId(user.id);
    setSavedNickname(user.nickname);
    update({
      name: user.nickname,
      ...(user.ranked !== undefined && { ranked: user.ranked }),
      ...(user.warhead !== undefined && { warhead: WARHEADS[user.warhead]?.id ?? "heavy" }),
    });
    setRegistrationStatus("ready");
  }

  function changeRanked(ranked: boolean) {
    update({ ranked });
    if (userId !== null) void updatePodSettings(userId, { ranked }).catch(() => {});
  }

  function changeWarhead(warhead: WarheadId) {
    update({ warhead });
    if (userId !== null) {
      void updatePodSettings(userId, { warhead: WARHEADS.findIndex((w) => w.id === warhead) }).catch(() => {});
    }
  }

  function retryUser() {
    setRegistrationStatus("loading");
    void ensureUser().then(applyUser, () => setRegistrationStatus("failed"));
  }

  useEffect(() => {
    void ensureUser().then(applyUser, () => setRegistrationStatus("failed"));
  }, []);

  function commitNickname() {
    const trimmed = settings.name.trim();
    if (userId === null || trimmed === "" || trimmed === savedNickname) {
      update({ name: savedNickname });
      return;
    }
    const request = ++nicknameRequest.current;
    setNicknameError(false);
    const save = async () => {
      try {
        const user = await updateNickname(userId, trimmed);
        if (request !== nicknameRequest.current) return;
        rememberUser(user);
        setSavedNickname(user.nickname);
        update({ name: user.nickname });
      } catch {
        if (request === nicknameRequest.current) setNicknameError(true);
      }
    };
    nicknameUpdateQueue.current = nicknameUpdateQueue.current.then(save, save);
  }

  function changeNickname(name: string) {
    nicknameRequest.current += 1;
    setNicknameError(false);
    update({ name });
  }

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
          <div className="pod-name">
            <label htmlFor={nameId} className="field-label">
              なまえ
            </label>
            <input
              id={nameId}
              type="text"
              className="pod-name__input"
              placeholder="あなたの名前"
              value={settings.name}
              disabled={registrationStatus !== "ready"}
              onChange={(e) => changeNickname(e.target.value)}
              onBlur={commitNickname}
            />
            {registrationStatus === "loading" && <span className="pod-name__status">準備中…</span>}
            {registrationStatus === "failed" && (
              <button type="button" className="pod-name__retry" onClick={retryUser}>
                登録に失敗しました。再試行
              </button>
            )}
            {nicknameError && <span className="pod-name__status">保存に失敗しました。もう一度お試しください。</span>}
          </div>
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
              onClick={() => changeRanked(!settings.ranked)}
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
              onClick={() => changeWarhead(w.id)}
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
