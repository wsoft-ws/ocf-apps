import { Link, getRouteApi, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { POD_ICONS, isPodIconUnlocked, podIconAt, podIconIndex, type PodIconId } from "../../data/pod-icons";
import { usePodSettings, type WarheadId } from "../../data/pod-settings";
import { isCollectionComplete, reloadCollection, useCollection } from "../../lib/collection";
import { ensureUser, fetchUser, rememberUser, updateNickname, updatePodSettings } from "../../lib/current-user";
import { formatClock, formatCountdown, isWaiting, useMyTeam, useNow } from "../../lib/team";
import { AppTabs, AppWindow } from "../app-window";
import { ClockIcon, TicketIcon } from "../booking-ticket";
import { POD_TABS } from "../tabs";
import { DeptChip, Screen, ScreenBar } from "../screen";
import { LockIcon, PodIcon } from "./pod-icon";

const WARHEADS: { id: WarheadId; name: string; effect: string }[] = [
  { id: "heavy", name: "Heavy", effect: "高ダメージ" },
  { id: "spread", name: "Spread", effect: "着弾で拡散" },
  { id: "rapid", name: "Rapid", effect: "連射" },
  { id: "homing", name: "Homing", effect: "追尾" },
];

type RegistrationStatus = "loading" | "failed" | "ready";

const routeApi = getRouteApi("/_stage/blast/");

/** シューティング側(人事部)のホーム。Pod設定.app */
export function PodSetupScreen() {
  const nameId = useId();
  const [settings, update] = usePodSettings();
  const [userId, setUserId] = useState<number | null>(null);
  const [savedNickname, setSavedNickname] = useState("");
  const [registrationStatus, setRegistrationStatus] = useState<RegistrationStatus>("loading");
  const [nicknameError, setNicknameError] = useState(false);
  const { icon: requestedIcon } = routeApi.useSearch();
  const navigate = useNavigate();
  const [pickerOpen, setPickerOpen] = useState(requestedIcon !== undefined);
  const teamState = useMyTeam();
  const now = useNow();
  const team = teamState.status === "ready" ? teamState.team : null;
  // 受付(集合時間の10分前)まではPodが割り当てられていない
  const waiting = team !== null && isWaiting(team, now);
  const nicknameRequest = useRef(0);
  const nicknameUpdateQueue = useRef(Promise.resolve());

  const applyUser = useCallback(
    (user: Awaited<ReturnType<typeof ensureUser>>) => {
      setUserId(user.id);
      setSavedNickname(user.nickname);
      update({
        name: user.nickname,
        ...(user.ranked !== undefined && { ranked: user.ranked }),
        ...(user.warhead !== undefined && { warhead: WARHEADS[user.warhead]?.id ?? "heavy" }),
        ...(user.icon !== undefined && { icon: podIconAt(user.icon) }),
      });
      setRegistrationStatus("ready");
    },
    [update],
  );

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

  function closePicker() {
    setPickerOpen(false);
    if (requestedIcon !== undefined) void navigate({ to: "/blast", search: {}, replace: true });
  }

  function changeIcon(icon: PodIconId) {
    update({ icon });
    closePicker();
    if (userId !== null) void updatePodSettings(userId, { icon: podIconIndex(icon) }).catch(() => {});
  }

  function retryUser() {
    setRegistrationStatus("loading");
    void ensureUser().then(applyUser, () => setRegistrationStatus("failed"));
  }

  useEffect(() => {
    void ensureUser().then(applyUser, () => setRegistrationStatus("failed"));
  }, [applyUser]);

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
      headHeight={250}
      overlap={64}
      crop={40}
      scene="setup"
      overlay={
        pickerOpen && (
          <IconPicker
            current={settings.icon}
            requested={requestedIcon}
            onCancel={closePicker}
            onApply={changeIcon}
          />
        )
      }
      head={
        <>
          <ScreenBar />
          <h1 className="screen-title">Pod設定</h1>
          <span className="chip-row">
            <DeptChip />
            {team && (
              <Link to="/blast/ticket" className="head-chip">
                <TicketIcon />
                採用通知
              </Link>
            )}
          </span>
        </>
      }
    >
      <AppWindow title="Pod設定.app">
        {team && waiting && (
          <Link to="/blast/ticket" className="wait-card">
            <ClockIcon />
            <span className="wait-card__text">
              <span className="wait-card__title">受付前・集合 {formatClock(team.meetAt)}</span>
              <span className="wait-card__note">受付で採用通知を見せてください</span>
            </span>
            <span className="wait-card__left">
              <span className="wait-card__caption">受付まで</span>
              <span className="wait-card__value">{formatCountdown(team.opensAt, now)}</span>
            </span>
          </Link>
        )}
        <div className="pod-profile">
          <div className="pod-icon-field">
            <span className="field-label" aria-hidden="true">
              アイコン
            </span>
            <button
              type="button"
              className="pod-icon-button"
              aria-label={`アイコンを変える（いまは${POD_ICONS[podIconIndex(settings.icon)].name}）`}
              aria-haspopup="dialog"
              onClick={() => setPickerOpen(true)}
            >
              <PodIcon icon={settings.icon} size={36} />
              <span className="pod-icon-button__badge">
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 20l4-1 11-11-3-3L5 16z" />
                </svg>
              </span>
            </button>
          </div>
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

        <span className="field-row">
          <span className="field-label">特殊弾頭</span>
          <span className="field-row__hint">タップした弾頭がそのまま装填されます</span>
        </span>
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

/** アイコン.app。下から出るシートで、選んでから「これにする」で確定する */
function IconPicker({
  current,
  requested,
  onCancel,
  onApply,
}: {
  current: PodIconId;
  /** URL(?icon=)で指定された、最初に選んだ状態にしておきたいアイコン。まだ解放されていなければ選ばない */
  requested?: PodIconId;
  onCancel: () => void;
  onApply: (icon: PodIconId) => void;
}) {
  const collectionComplete = isCollectionComplete(useCollection());
  const [crownUnlocked, setCrownUnlocked] = useState(false);
  const unlocked = (id: PodIconId) => isPodIconUnlocked(id, { crownUnlocked, collectionComplete });
  const [draft, setDraft] = useState(requested ?? current);
  // ロック中のアイコンは選べない。URLで指定されても、解放されるまでは今のアイコンのままにする
  // (解放状況はmantleから読み込むので、読み込めて解放されていればその時点で選んだ状態になる)
  const selected = unlocked(draft) ? draft : current;
  const sheetRef = useRef<HTMLDivElement>(null);
  const locked = POD_ICONS.filter((icon) => "unlock" in icon && !unlocked(icon.id));

  useEffect(() => {
    sheetRef.current?.focus();
  }, []);

  // 解放状況はプレイで変わるので、開くたびにmantleから読み直す(端末に保存したユーザーは古いことがある)
  useEffect(() => {
    reloadCollection();
    let cancelled = false;
    void ensureUser()
      .then((user) => fetchUser(user.id))
      .then(
        (user) => {
          if (!cancelled) setCrownUnlocked(user.crown_unlocked === true);
        },
        () => {},
      );
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div
      className="sheet-backdrop"
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
    >
      <div ref={sheetRef} className="sheet" role="dialog" aria-modal="true" aria-label="アイコンを選ぶ" tabIndex={-1}>
        <div className="app-window__titlebar">
          <span className="app-window__rule" />
          <h2 className="app-window__title">アイコン.app</h2>
          <span className="app-window__rule" />
        </div>
        <div className="sheet__body">
          <div className="icon-preview">
            <span className="icon-preview__frame">
              <PodIcon icon={selected} size={52} />
            </span>
            <span className="stack">
              <span className="icon-preview__caption">ランキングに表示されるアイコン</span>
              <span className="icon-preview__name">{POD_ICONS[podIconIndex(selected)].name}</span>
            </span>
          </div>
          <div className="icon-grid">
            {POD_ICONS.map((icon) =>
              unlocked(icon.id) ? (
                <button
                  key={icon.id}
                  type="button"
                  className="icon-choice"
                  aria-pressed={icon.id === selected}
                  onClick={() => setDraft(icon.id)}
                >
                  <PodIcon icon={icon.id} size={34} />
                  <span className="icon-choice__name">{icon.name}</span>
                </button>
              ) : (
                <div key={icon.id} className="icon-choice icon-choice--locked" aria-label={`${icon.name}（ロック中）`}>
                  <span className="icon-choice__locked-art">
                    <PodIcon icon={icon.id} size={34} />
                  </span>
                  <span className="icon-choice__lock">
                    <LockIcon size={16} />
                  </span>
                  <span className="icon-choice__name">{icon.name}</span>
                </div>
              ),
            )}
          </div>
          {locked.length > 0 && (
            <ul className="unlock-list">
              {locked.map((icon) => (
                <li key={icon.id}>
                  <LockIcon size={12} />
                  <b>{icon.name}</b>：{"unlock" in icon && icon.unlock}
                </li>
              ))}
            </ul>
          )}
          <div className="sheet__actions">
            <button type="button" className="sheet__cancel" onClick={onCancel}>
              やめる
            </button>
            <button type="button" className="sheet__apply" onClick={() => onApply(selected)}>
              これにする
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Spreadのアイコンの破片: 線の始点・終点と、先の丸の位置・色
const SPREAD_SHARDS: [number, number, number, number, number, number, string][] = [
  [40, 22, 40, 13, 40, 9, "#2B3550"],
  [45.7, 24.3, 52, 18, 54.8, 15.2, "#5B6B93"],
  [48, 30, 57, 30, 61, 30, "#2B3550"],
  [45.7, 35.7, 52, 42, 54.8, 44.8, "#5B6B93"],
  [40, 38, 40, 47, 40, 51, "#2B3550"],
  [34.3, 35.7, 28, 42, 25.2, 44.8, "#5B6B93"],
  [34.3, 24.3, 28, 18, 25.2, 15.2, "#2B3550"],
];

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
          <path d="M4 46 L23 37" stroke="#8C9BC0" strokeWidth="2.5" strokeDasharray="2 3" strokeLinecap="round" />
          <circle cx="25" cy="36" r="4" fill="#2B3550" />
          {/* 着弾点(40,30)から8方向に弾ける */}
          {SPREAD_SHARDS.map(([x1, y1, x2, y2, cx, cy, fill]) => (
            <g key={`${cx}-${cy}`}>
              <path d={`M${x1} ${y1} L${x2} ${y2}`} stroke="#8C9BC0" strokeWidth="2.2" strokeLinecap="round" />
              <circle cx={cx} cy={cy} r="3.2" fill={fill} />
            </g>
          ))}
          <circle cx="40" cy="30" r="5.5" fill="#F2B79A" />
        </svg>
      );
    case "rapid":
      return (
        <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
          <rect x="3" y="25" width="12" height="14" rx="3" fill="#2B3550" />
          <rect x="13" y="28" width="5" height="8" rx="1.5" fill="#5B6B93" />
          <path d="M19 32 l3 -3.5 l0 7 z" fill="#F2B79A" />
          <circle cx="27" cy="32" r="3.4" fill="#2B3550" />
          <circle cx="38" cy="32" r="3.4" fill="#2B3550" />
          <circle cx="49" cy="32" r="3.4" fill="#2B3550" />
          <circle cx="60" cy="32" r="3.4" fill="#2B3550" />
        </svg>
      );
    case "homing":
      return (
        <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
          <path
            d="M10 52 C 14 20, 34 10, 46 22"
            fill="none"
            stroke="#8C9BC0"
            strokeWidth="2.5"
            strokeDasharray="3 4"
            strokeLinecap="round"
          />
          <circle cx="10" cy="52" r="5" fill="#2B3550" />
          <circle cx="48" cy="30" r="11" fill="none" stroke="#2B3550" strokeWidth="3" />
          <path d="M48 15 v6 M48 39 v6 M33 30 h6 M57 30 h6" stroke="#2B3550" strokeWidth="3" strokeLinecap="round" />
          <circle cx="48" cy="30" r="3.5" fill="#F2B79A" />
        </svg>
      );
  }
}
