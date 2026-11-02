import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

import { useAttractionSettings, useReservations } from "@/api/hooks";
import { RESERVATION_SLOT_MINUTES, type Reservation } from "@/api/types";
import { type Slot, type SlotStatus, upcomingSlots } from "@/lib/slots";
import { STAGE_HEIGHT, STAGE_WIDTH, useStageScale } from "@/lib/stage";

const VISIBLE_SLOTS = 5;

type Attraction = {
  type: Reservation["type"];
  tag: string;
  title: string;
  app: string;
  duration: string;
  people: string;
  banner: ReactNode;
  colors: {
    ink: string;
    card: string;
    accent: string;
    accentInk: string;
    sub: string;
    line: string;
    muted: string;
    bannerText: string;
  };
};

const GROUND_BANNER = (
  <svg width="900" height="150" viewBox="0 0 900 150" className="absolute top-0 left-0 block" aria-hidden="true">
    <rect width="900" height="60" fill="#E9DCCF" />
    <rect y="60" width="900" height="44" fill="#E3D0C2" />
    <rect y="104" width="900" height="46" fill="#DCC3B4" />
    <circle cx="745" cy="50" r="14" fill="#F4E6D8" />
    <g transform="translate(700 58) scale(0.8)">
      <path d="M0 18 L80 0 L160 18 Z" fill="#3E3A3C" />
      <rect y="18" width="160" height="80" fill="#4A4547" />
      {[
        [12, 30, true], [12, 52, false], [12, 74, false],
        [48, 30, false], [48, 52, false], [48, 74, true],
        [84, 30, false], [84, 52, true], [84, 74, false],
        [120, 30, true], [120, 52, false], [120, 74, false],
      ].map(([x, y, lit]) => (
        <rect key={`${x}-${y}`} x={Number(x)} y={Number(y)} width="20" height="14" fill={lit ? "#F2C89B" : "#6A6264"} />
      ))}
    </g>
    <rect y="136" width="900" height="14" fill="#9C8C85" />
  </svg>
);

const SKY_BANNER = (
  <svg width="900" height="150" viewBox="0 0 900 150" className="absolute top-0 left-0 block" aria-hidden="true">
    <rect width="900" height="60" fill="#1E2640" />
    <rect y="60" width="900" height="44" fill="#232C4A" />
    <rect y="104" width="900" height="46" fill="#29335A" />
    {[
      [60, 20], [180, 110], [300, 40], [420, 130], [520, 16], [610, 96], [860, 30], [720, 120],
    ].map(([cx, cy]) => (
      <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.6" fill="#C9D1E6" />
    ))}
    <circle cx="450" cy="1376" r="1240" fill="#F2B79A" />
    <circle cx="450" cy="1382" r="1238" fill="#C9D1E6" />
    <circle cx="450" cy="1390" r="1236" fill="#8C9BC0" />
    <circle cx="450" cy="1404" r="1236" fill="#6476A3" />
    <g transform="translate(780 52) scale(1.6)">
      <ellipse cx="20" cy="14" rx="12" ry="8" fill="#EEF0F5" />
      <ellipse cx="20" cy="14" rx="19" ry="3.4" fill="#8C9BC0" />
      <circle cx="20" cy="4" r="2.6" fill="#F2B79A" />
    </g>
  </svg>
);

/** 所要時間・人数・最終受付は運営の決めごとなのでここで持つ(デザインの値)。 */
const ATTRACTIONS: Attraction[] = [
  {
    type: "mistery",
    tag: "謎解き · 在庫管理部",
    title: "ORBITAL ARCHIVE",
    app: "謎解き.app",
    duration: "約50分",
    people: "1〜4人",
    banner: GROUND_BANNER,
    colors: {
      ink: "#3E3836",
      card: "#FBF8F4",
      accent: "#E8742A",
      accentInk: "#221E1D",
      sub: "#6E625C",
      line: "#F2C2A0",
      muted: "#A8968A",
      bannerText: "#3E3836",
    },
  },
  {
    type: "shooting",
    tag: "シューティング · 人事部",
    title: "BLAST THE SKY",
    app: "シューティング.app",
    duration: "約10分",
    people: "1〜3人",
    banner: SKY_BANNER,
    colors: {
      ink: "#1B2238",
      card: "#F6F7FA",
      accent: "#7C95E6",
      accentInk: "#1B2238",
      sub: "#5B6B93",
      line: "#C9D1E6",
      muted: "#8C9BC0",
      bannerText: "#EEF0F5",
    },
  },
];

const STATUS_LABELS: Record<SlotStatus, string> = {
  open: "空きあり",
  few: "残りわずか",
  full: "満席",
};

/** 最終受付は11/3のみ短縮(15:00/15:45)、それ以外は通常(17:00/17:45)。運営の決めごと。 */
function getLastAccept(type: Reservation["type"], now: Date) {
  const isNov3 = now.getMonth() === 10 && now.getDate() === 3;
  if (type === "mistery") return isNov3 ? "15:00" : "17:00";
  return isNov3 ? "15:45" : "17:45";
}

function isPastLastAccept(now: Date, lastAccept: string) {
  const [hour, minute] = lastAccept.split(":").map(Number);
  const deadline = new Date(now);
  deadline.setHours(hour, minute, 0, 0);
  return now >= deadline;
}

function formatTime(date: Date) {
  return `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function formatDate(date: Date) {
  return `${date.getMonth() + 1}月${date.getDate()}日（${"日月火水木金土".charAt(date.getDay())}）`;
}

function StatusIcon({ status, color, size = 34 }: { status: SlotStatus; color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      {status === "open" && <circle cx="20" cy="20" r="14" fill="none" stroke={color} strokeWidth="5" />}
      {status === "few" && (
        <path d="M20 6 L35 33 H5 Z" fill="none" stroke={color} strokeWidth="5" strokeLinejoin="round" />
      )}
      {status === "full" && (
        <path d="M8 8 L32 32 M32 8 L8 32" stroke={color} strokeWidth="5" strokeLinecap="round" />
      )}
    </svg>
  );
}

function OcfLogo() {
  return (
    <svg width="56" height="56" viewBox="0 0 100 100" fill="none" aria-label="OCF">
      <circle cx="50" cy="50" r="36" stroke="#3E3836" strokeWidth="13" strokeDasharray="204 22.2" transform="rotate(167 50 50)" />
      <line x1="50" y1="50" x2="91" y2="26" stroke="#3E3836" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="50" cy="50" r="7.5" fill="#3E3836" />
      <circle cx="35.3" cy="58.5" r="4.2" fill="#3E3836" />
      <circle cx="26.6" cy="63.5" r="2.8" fill="#3E3836" />
      <circle cx="19.7" cy="67.5" r="1.8" fill="#3E3836" />
    </svg>
  );
}

function SlotRow({ slot, highlighted }: { slot: Slot; highlighted: boolean }) {
  const full = slot.status === "full";
  const rowClass = full
    ? "border-2 border-transparent bg-transparent"
    : highlighted
      ? "border-3 border-(--ink) bg-(--line)"
      : "border-2 border-(--line) bg-white";
  return (
    <div className={`grid h-[54px] grid-cols-[150px_56px_1fr_auto] items-center gap-[18px] rounded-[12px] px-[22px] ${rowClass}`}>
      <span className={`font-[Outfit,sans-serif] text-[36px] font-normal ${full ? "text-(--muted)" : "text-(--ink)"}`}>
        {formatTime(slot.at)}
      </span>
      <StatusIcon status={slot.status} color={full ? "var(--muted)" : "var(--ink)"} />
      <span className={`text-[30px] font-bold ${full ? "text-(--muted)" : "text-(--ink)"}`}>
        {STATUS_LABELS[slot.status]}
      </span>
      <span className={`text-[26px] ${full ? "text-(--muted)" : "text-(--sub)"}`}>
        {full ? "" : `あと ${slot.remaining}組`}
      </span>
    </div>
  );
}

function AttractionPanel({
  attraction,
  reservations,
  now,
  continuousOperation,
}: {
  attraction: Attraction;
  /** 予約を取得できていないとき(読み込み中・取得失敗)はundefined。空きを推測では出さない。 */
  reservations: Reservation[] | undefined;
  now: Date;
  /** trueの間は「次の空き」を固定枠の案内の代わりに「随時運行」と表示する。 */
  continuousOperation: boolean;
}) {
  const { colors } = attraction;
  const lastAccept = getLastAccept(attraction.type, now);
  const slots = reservations && upcomingSlots(reservations, attraction.type, now, lastAccept);
  const next = slots?.find((slot) => slot.status !== "full");
  // 最終受付の時刻になった、またそれまでの空きがなくなった(満席)場合は「本日終了」にする。
  // 時刻判定はAPI応答を待たずに分かるため、reservations未取得(読み込み中・失敗)でも適用する。
  const closed = isPastLastAccept(now, lastAccept);
  const lastAcceptLabel = closed || (slots && !next) ? "本日終了" : lastAccept;
  const style = {
    "--ink": colors.ink,
    "--card": colors.card,
    "--accent": colors.accent,
    "--accent-ink": colors.accentInk,
    "--sub": colors.sub,
    "--line": colors.line,
    "--muted": colors.muted,
  } as CSSProperties;

  return (
    <section
      style={style}
      className="relative flex flex-col overflow-hidden rounded-[28px] border-4 border-(--ink) bg-(--card) text-(--ink) shadow-[0_8px_0_var(--ink)]"
    >
      <div className="relative h-[150px] shrink-0">
        {attraction.banner}
        <div
          className="absolute top-[18px] right-[32px] left-[32px] flex flex-col gap-[6px]"
          style={{ color: colors.bannerText }}
        >
          <span className="self-start rounded-full bg-(--accent) px-[16px] py-[4px] text-[22px] font-bold text-(--accent-ink)">
            {attraction.tag}
          </span>
          <span className="font-[Outfit,'Zen_Maru_Gothic',sans-serif] text-[62px] leading-[1.1] font-light tracking-[0.02em] whitespace-nowrap">
            {attraction.title}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-[12px] border-y-4 border-(--ink) px-[24px] py-[10px]">
        <span className="h-[12px] grow bg-[repeating-linear-gradient(var(--ink)_0_2px,transparent_2px_5px)]" />
        <span className="text-[24px] font-bold">{attraction.app}</span>
        <span className="h-[12px] grow bg-[repeating-linear-gradient(var(--ink)_0_2px,transparent_2px_5px)]" />
      </div>

      <div className="flex min-h-0 grow flex-col gap-[14px] px-[30px] pt-[20px] pb-[16px]">
        <div className="grid grid-cols-[1.25fr_1fr] gap-[22px]">
          <div className="flex flex-col gap-[4px] rounded-[20px] border-3 border-(--ink) bg-(--accent) px-[24px] py-[16px] text-(--accent-ink) shadow-[0_5px_0_var(--ink)]">
            <span className="text-[28px] font-bold">次の空き</span>
            {closed ? (
              <span className="flex h-[96px] items-center text-[40px] font-bold">本日の受付は終了しました</span>
            ) : continuousOperation ? (
              <span className="flex h-[96px] items-center font-[Outfit,'Zen_Maru_Gothic',sans-serif] text-[64px] leading-none font-light">
                随時運行
              </span>
            ) : next ? (
              <span className="flex items-baseline gap-[18px]">
                <span className="font-[Outfit,sans-serif] text-[96px] leading-none font-light">
                  {formatTime(next.at)}
                </span>
                <span className="text-[30px] font-bold">あと {next.remaining}組</span>
              </span>
            ) : (
              <span className="flex h-[96px] items-center text-[40px] font-bold">
                {!slots
                  ? "確認中"
                  : slots.length === 0
                    ? "本日の受付は終了しました"
                    : "本日は満席です"}
              </span>
            )}
          </div>
          <div className="grid grid-rows-3 overflow-hidden rounded-[20px] border-3 border-(--ink) bg-white">
            <span className="flex items-center justify-between border-b-2 border-(--line) px-[24px]">
              <span className="text-[26px] text-(--sub)">所要時間</span>
              <span className="text-[38px] font-bold">{attraction.duration}</span>
            </span>
            <span className="flex items-center justify-between border-b-2 border-(--line) px-[24px]">
              <span className="text-[26px] text-(--sub)">人数</span>
              <span className="text-[34px] font-bold">{attraction.people}</span>
            </span>
            <span className="flex items-center justify-between px-[24px]">
              <span className="text-[26px] text-(--sub)">最終受付</span>
              <span className="font-[Outfit,sans-serif] text-[36px] font-medium">{lastAcceptLabel}</span>
            </span>
          </div>
        </div>

        <div className="flex items-baseline justify-between px-[6px]">
          <span className="text-[28px] font-bold">このあとの枠</span>
          <span className="text-[24px] text-(--sub)">
            {RESERVATION_SLOT_MINUTES[attraction.type] === 60 ? "1時間" : `${RESERVATION_SLOT_MINUTES[attraction.type]}分`}ごと
          </span>
        </div>
        {slots ? (
          <div className="flex flex-col gap-[6px]">
            {slots.slice(0, VISIBLE_SLOTS).map((slot) => (
              <SlotRow key={slot.at.getTime()} slot={slot} highlighted={slot === next} />
            ))}
          </div>
        ) : (
          <p className="px-[6px] text-[28px] text-(--sub)">
            受付状況を確認しています。くわしくは入口の受付へおたずねください。
          </p>
        )}
      </div>
    </section>
  );
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** 会場に常設する「本日の受付状況」モニター。予約は15秒ごとに取り直す。 */
export function MonitorPage() {
  const scale = useStageScale();
  const now = useNow();
  // 直近の取得が成功しているときだけ空きを出す。読み込み中や取得失敗(前回のデータが
  // 残っていても古くなっている)のときに全枠「空きあり」や古い空きを見せないため。
  const { data, isSuccess } = useReservations(15_000);
  const reservations = isSuccess ? data : undefined;
  // reservationsと同じく、直近の取得が成功しているときだけ設定を信用する。取得失敗時に
  // 古い随時運行フラグが残って「本日終了」等の案内より優先されてしまうのを防ぐ。
  const { data: settingsData, isSuccess: isSettingsSuccess } = useAttractionSettings(15_000);
  const settings = isSettingsSuccess ? settingsData : undefined;

  return (
    <div className="fixed inset-0 flex items-center justify-center overflow-hidden bg-[linear-gradient(90deg,#E9E1D8_0_50%,#DDE2EE_50%_100%)]">
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Outfit:wght@200;300;400;500;600&family=Zen+Maru+Gothic:wght@400;500;700&display=swap"
        precedence="default"
      />
      <style>{"@keyframes monitor-colon{0%,100%{opacity:1}50%{opacity:0.2}}"}</style>
      <div
        className="flex shrink-0 flex-col gap-[26px] px-[44px] pt-[34px] pb-[30px] font-['Zen_Maru_Gothic',sans-serif] text-[#3E3836]"
        style={{ width: STAGE_WIDTH, height: STAGE_HEIGHT, transform: `scale(${scale})` }}
      >
        <header className="flex h-[84px] shrink-0 items-center justify-between">
          <span className="flex items-center gap-[20px]">
            <OcfLogo />
            <span className="flex flex-col gap-[2px]">
              <span className="font-[Outfit,'Zen_Maru_Gothic',sans-serif] text-[54px] leading-none font-light tracking-[0.02em] whitespace-nowrap">
                本日の受付状況
              </span>
              <span className="text-[22px] text-[#6E625C]">OCF 地球基地 SITE-24 "SAGITTARIUS"</span>
            </span>
          </span>
          <span className="flex items-center gap-[22px] text-[#1B2238]">
            <span className="flex flex-col items-end gap-[4px]">
              <span className="text-[22px] text-[#5B6B93]">いま</span>
              <span className="text-[24px] font-bold">{formatDate(now)}</span>
            </span>
            <span className="font-[Outfit,sans-serif] text-[84px] leading-none font-extralight">
              {now.getHours()}
              <span style={{ animation: "monitor-colon 2s steps(1) infinite" }}>:</span>
              {String(now.getMinutes()).padStart(2, "0")}
            </span>
          </span>
        </header>

        <main className="grid min-h-0 grow grid-cols-2 gap-[44px]">
          {ATTRACTIONS.map((attraction) => (
            <AttractionPanel
              key={attraction.type}
              attraction={attraction}
              reservations={reservations}
              now={now}
              continuousOperation={
                settings?.find((s) => s.type === attraction.type)?.continuous_operation ?? false
              }
            />
          ))}
        </main>

        <footer className="flex h-[56px] shrink-0 items-center justify-between">
          <span className="flex items-center gap-[30px] text-[26px] font-bold">
            <span className="flex items-center gap-[10px]">
              <StatusIcon status="open" color="#3E3836" size={32} />
              空きあり
            </span>
            <span className="flex items-center gap-[10px]">
              <StatusIcon status="few" color="#3E3836" size={32} />
              残りわずか
            </span>
            <span className="flex items-center gap-[10px] text-[#6E625C]">
              <StatusIcon status="full" color="#A8968A" size={32} />
              満席
            </span>
          </span>
          <span className="flex items-center gap-[14px] text-[28px] font-bold text-[#1B2238]">
            予約・当日の受付は
            <span className="rounded-full bg-[#1B2238] px-[20px] py-[6px] text-[#F6F7FA]">入口の受付</span>へ
          </span>
        </footer>
      </div>
    </div>
  );
}
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

import { useAttractionSettings, useReservations } from "@/api/hooks";
import { RESERVATION_SLOT_MINUTES, type Reservation } from "@/api/types";
import { type Slot, type SlotStatus, upcomingSlots } from "@/lib/slots";
import { STAGE_HEIGHT, STAGE_WIDTH, useStageScale } from "@/lib/stage";

const VISIBLE_SLOTS = 5;

type Attraction = {
  type: Reservation["type"];
  tag: string;
  title: string;
  app: string;
  duration: string;
  people: string;
  banner: ReactNode;
  colors: {
    ink: string;
    card: string;
    accent: string;
    accentInk: string;
    sub: string;
    line: string;
    muted: string;
    bannerText: string;
  };
};

const GROUND_BANNER = (
  <svg width="900" height="150" viewBox="0 0 900 150" className="absolute top-0 left-0 block" aria-hidden="true">
    <rect width="900" height="60" fill="#E9DCCF" />
    <rect y="60" width="900" height="44" fill="#E3D0C2" />
    <rect y="104" width="900" height="46" fill="#DCC3B4" />
    <circle cx="745" cy="50" r="14" fill="#F4E6D8" />
    <g transform="translate(700 58) scale(0.8)">
      <path d="M0 18 L80 0 L160 18 Z" fill="#3E3A3C" />
      <rect y="18" width="160" height="80" fill="#4A4547" />
      {[
        [12, 30, true], [12, 52, false], [12, 74, false],
        [48, 30, false], [48, 52, false], [48, 74, true],
        [84, 30, false], [84, 52, true], [84, 74, false],
        [120, 30, true], [120, 52, false], [120, 74, false],
      ].map(([x, y, lit]) => (
        <rect key={`${x}-${y}`} x={Number(x)} y={Number(y)} width="20" height="14" fill={lit ? "#F2C89B" : "#6A6264"} />
      ))}
    </g>
    <rect y="136" width="900" height="14" fill="#9C8C85" />
  </svg>
);

const SKY_BANNER = (
  <svg width="900" height="150" viewBox="0 0 900 150" className="absolute top-0 left-0 block" aria-hidden="true">
    <rect width="900" height="60" fill="#1E2640" />
    <rect y="60" width="900" height="44" fill="#232C4A" />
    <rect y="104" width="900" height="46" fill="#29335A" />
    {[
      [60, 20], [180, 110], [300, 40], [420, 130], [520, 16], [610, 96], [860, 30], [720, 120],
    ].map(([cx, cy]) => (
      <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.6" fill="#C9D1E6" />
    ))}
    <circle cx="450" cy="1376" r="1240" fill="#F2B79A" />
    <circle cx="450" cy="1382" r="1238" fill="#C9D1E6" />
    <circle cx="450" cy="1390" r="1236" fill="#8C9BC0" />
    <circle cx="450" cy="1404" r="1236" fill="#6476A3" />
    <g transform="translate(780 52) scale(1.6)">
      <ellipse cx="20" cy="14" rx="12" ry="8" fill="#EEF0F5" />
      <ellipse cx="20" cy="14" rx="19" ry="3.4" fill="#8C9BC0" />
      <circle cx="20" cy="4" r="2.6" fill="#F2B79A" />
    </g>
  </svg>
);

/** 所要時間・人数・最終受付は運営の決めごとなのでここで持つ(デザインの値)。 */
const ATTRACTIONS: Attraction[] = [
  {
    type: "mistery",
    tag: "謎解き · 在庫管理部",
    title: "ORBITAL ARCHIVE",
    app: "謎解き.app",
    duration: "約1時間",
    people: "1〜4人",
    banner: GROUND_BANNER,
    colors: {
      ink: "#3E3836",
      card: "#FBF8F4",
      accent: "#E8742A",
      accentInk: "#221E1D",
      sub: "#6E625C",
      line: "#F2C2A0",
      muted: "#A8968A",
      bannerText: "#3E3836",
    },
  },
  {
    type: "shooting",
    tag: "シューティング · 人事部",
    title: "BLAST THE SKY",
    app: "シューティング.app",
    duration: "約10分",
    people: "1〜3人",
    banner: SKY_BANNER,
    colors: {
      ink: "#1B2238",
      card: "#F6F7FA",
      accent: "#7C95E6",
      accentInk: "#1B2238",
      sub: "#5B6B93",
      line: "#C9D1E6",
      muted: "#8C9BC0",
      bannerText: "#EEF0F5",
    },
  },
];

const STATUS_LABELS: Record<SlotStatus, string> = {
  open: "空きあり",
  few: "残りわずか",
  full: "満席",
};

/** 最終受付は11/3のみ短縮(15:00/15:45)、それ以外は通常(17:00/17:45)。運営の決めごと。 */
function getLastAccept(type: Reservation["type"], now: Date) {
  const isNov3 = now.getMonth() === 10 && now.getDate() === 3;
  if (type === "mistery") return isNov3 ? "15:00" : "17:00";
  return isNov3 ? "15:45" : "17:45";
}

function isPastLastAccept(now: Date, lastAccept: string) {
  const [hour, minute] = lastAccept.split(":").map(Number);
  const deadline = new Date(now);
  deadline.setHours(hour, minute, 0, 0);
  return now >= deadline;
}

function formatTime(date: Date) {
  return `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function formatDate(date: Date) {
  return `${date.getMonth() + 1}月${date.getDate()}日（${"日月火水木金土".charAt(date.getDay())}）`;
}

function StatusIcon({ status, color, size = 34 }: { status: SlotStatus; color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      {status === "open" && <circle cx="20" cy="20" r="14" fill="none" stroke={color} strokeWidth="5" />}
      {status === "few" && (
        <path d="M20 6 L35 33 H5 Z" fill="none" stroke={color} strokeWidth="5" strokeLinejoin="round" />
      )}
      {status === "full" && (
        <path d="M8 8 L32 32 M32 8 L8 32" stroke={color} strokeWidth="5" strokeLinecap="round" />
      )}
    </svg>
  );
}

function OcfLogo() {
  return (
    <svg width="56" height="56" viewBox="0 0 100 100" fill="none" aria-label="OCF">
      <circle cx="50" cy="50" r="36" stroke="#3E3836" strokeWidth="13" strokeDasharray="204 22.2" transform="rotate(167 50 50)" />
      <line x1="50" y1="50" x2="91" y2="26" stroke="#3E3836" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="50" cy="50" r="7.5" fill="#3E3836" />
      <circle cx="35.3" cy="58.5" r="4.2" fill="#3E3836" />
      <circle cx="26.6" cy="63.5" r="2.8" fill="#3E3836" />
      <circle cx="19.7" cy="67.5" r="1.8" fill="#3E3836" />
    </svg>
  );
}

function SlotRow({ slot, highlighted }: { slot: Slot; highlighted: boolean }) {
  const full = slot.status === "full";
  const rowClass = full
    ? "border-2 border-transparent bg-transparent"
    : highlighted
      ? "border-3 border-(--ink) bg-(--line)"
      : "border-2 border-(--line) bg-white";
  return (
    <div className={`grid h-[54px] grid-cols-[150px_56px_1fr_auto] items-center gap-[18px] rounded-[12px] px-[22px] ${rowClass}`}>
      <span className={`font-[Outfit,sans-serif] text-[36px] font-normal ${full ? "text-(--muted)" : "text-(--ink)"}`}>
        {formatTime(slot.at)}
      </span>
      <StatusIcon status={slot.status} color={full ? "var(--muted)" : "var(--ink)"} />
      <span className={`text-[30px] font-bold ${full ? "text-(--muted)" : "text-(--ink)"}`}>
        {STATUS_LABELS[slot.status]}
      </span>
      <span className={`text-[26px] ${full ? "text-(--muted)" : "text-(--sub)"}`}>
        {full ? "" : `あと ${slot.remaining}組`}
      </span>
    </div>
  );
}

function AttractionPanel({
  attraction,
  reservations,
  now,
  continuousOperation,
}: {
  attraction: Attraction;
  /** 予約を取得できていないとき(読み込み中・取得失敗)はundefined。空きを推測では出さない。 */
  reservations: Reservation[] | undefined;
  now: Date;
  /** trueの間は「次の空き」を固定枠の案内の代わりに「随時運行」と表示する。 */
  continuousOperation: boolean;
}) {
  const { colors } = attraction;
  const lastAccept = getLastAccept(attraction.type, now);
  const slots = reservations && upcomingSlots(reservations, attraction.type, now, lastAccept);
  const next = slots?.find((slot) => slot.status !== "full");
  // 最終受付の時刻になった、またそれまでの空きがなくなった(満席)場合は「本日終了」にする。
  // 時刻判定はAPI応答を待たずに分かるため、reservations未取得(読み込み中・失敗)でも適用する。
  const closed = isPastLastAccept(now, lastAccept);
  const lastAcceptLabel = closed || (slots && !next) ? "本日終了" : lastAccept;
  const style = {
    "--ink": colors.ink,
    "--card": colors.card,
    "--accent": colors.accent,
    "--accent-ink": colors.accentInk,
    "--sub": colors.sub,
    "--line": colors.line,
    "--muted": colors.muted,
  } as CSSProperties;

  return (
    <section
      style={style}
      className="relative flex flex-col overflow-hidden rounded-[28px] border-4 border-(--ink) bg-(--card) text-(--ink) shadow-[0_8px_0_var(--ink)]"
    >
      <div className="relative h-[150px] shrink-0">
        {attraction.banner}
        <div
          className="absolute top-[18px] right-[32px] left-[32px] flex flex-col gap-[6px]"
          style={{ color: colors.bannerText }}
        >
          <span className="self-start rounded-full bg-(--accent) px-[16px] py-[4px] text-[22px] font-bold text-(--accent-ink)">
            {attraction.tag}
          </span>
          <span className="font-[Outfit,'Zen_Maru_Gothic',sans-serif] text-[62px] leading-[1.1] font-light tracking-[0.02em] whitespace-nowrap">
            {attraction.title}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-[12px] border-y-4 border-(--ink) px-[24px] py-[10px]">
        <span className="h-[12px] grow bg-[repeating-linear-gradient(var(--ink)_0_2px,transparent_2px_5px)]" />
        <span className="text-[24px] font-bold">{attraction.app}</span>
        <span className="h-[12px] grow bg-[repeating-linear-gradient(var(--ink)_0_2px,transparent_2px_5px)]" />
      </div>

      <div className="flex min-h-0 grow flex-col gap-[14px] px-[30px] pt-[20px] pb-[16px]">
        <div className="grid grid-cols-[1.25fr_1fr] gap-[22px]">
          <div className="flex flex-col gap-[4px] rounded-[20px] border-3 border-(--ink) bg-(--accent) px-[24px] py-[16px] text-(--accent-ink) shadow-[0_5px_0_var(--ink)]">
            <span className="text-[28px] font-bold">次の空き</span>
            {closed ? (
              <span className="flex h-[96px] items-center text-[40px] font-bold">本日の受付は終了しました</span>
            ) : continuousOperation ? (
              <span className="flex h-[96px] items-center font-[Outfit,'Zen_Maru_Gothic',sans-serif] text-[64px] leading-none font-light">
                随時運行
              </span>
            ) : next ? (
              <span className="flex items-baseline gap-[18px]">
                <span className="font-[Outfit,sans-serif] text-[96px] leading-none font-light">
                  {formatTime(next.at)}
                </span>
                <span className="text-[30px] font-bold">あと {next.remaining}組</span>
              </span>
            ) : (
              <span className="flex h-[96px] items-center text-[40px] font-bold">
                {!slots
                  ? "確認中"
                  : slots.length === 0
                    ? "本日の受付は終了しました"
                    : "本日は満席です"}
              </span>
            )}
          </div>
          <div className="grid grid-rows-3 overflow-hidden rounded-[20px] border-3 border-(--ink) bg-white">
            <span className="flex items-center justify-between border-b-2 border-(--line) px-[24px]">
              <span className="text-[26px] text-(--sub)">所要時間</span>
              <span className="text-[38px] font-bold">{attraction.duration}</span>
            </span>
            <span className="flex items-center justify-between border-b-2 border-(--line) px-[24px]">
              <span className="text-[26px] text-(--sub)">人数</span>
              <span className="text-[34px] font-bold">{attraction.people}</span>
            </span>
            <span className="flex items-center justify-between px-[24px]">
              <span className="text-[26px] text-(--sub)">最終受付</span>
              <span className="font-[Outfit,sans-serif] text-[36px] font-medium">{lastAcceptLabel}</span>
            </span>
          </div>
        </div>

        <div className="flex items-baseline justify-between px-[6px]">
          <span className="text-[28px] font-bold">このあとの枠</span>
          <span className="text-[24px] text-(--sub)">
            {RESERVATION_SLOT_MINUTES[attraction.type] === 60 ? "1時間" : `${RESERVATION_SLOT_MINUTES[attraction.type]}分`}ごと
          </span>
        </div>
        {slots ? (
          <div className="flex flex-col gap-[6px]">
            {slots.slice(0, VISIBLE_SLOTS).map((slot) => (
              <SlotRow key={slot.at.getTime()} slot={slot} highlighted={slot === next} />
            ))}
          </div>
        ) : (
          <p className="px-[6px] text-[28px] text-(--sub)">
            受付状況を確認しています。くわしくは入口の受付へおたずねください。
          </p>
        )}
      </div>
    </section>
  );
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** 会場に常設する「本日の受付状況」モニター。予約は15秒ごとに取り直す。 */
export function MonitorPage() {
  const scale = useStageScale();
  const now = useNow();
  // 直近の取得が成功しているときだけ空きを出す。読み込み中や取得失敗(前回のデータが
  // 残っていても古くなっている)のときに全枠「空きあり」や古い空きを見せないため。
  const { data, isSuccess } = useReservations(15_000);
  const reservations = isSuccess ? data : undefined;
  // reservationsと同じく、直近の取得が成功しているときだけ設定を信用する。取得失敗時に
  // 古い随時運行フラグが残って「本日終了」等の案内より優先されてしまうのを防ぐ。
  const { data: settingsData, isSuccess: isSettingsSuccess } = useAttractionSettings(15_000);
  const settings = isSettingsSuccess ? settingsData : undefined;

  return (
    <div className="fixed inset-0 flex items-center justify-center overflow-hidden bg-[linear-gradient(90deg,#E9E1D8_0_50%,#DDE2EE_50%_100%)]">
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Outfit:wght@200;300;400;500;600&family=Zen+Maru+Gothic:wght@400;500;700&display=swap"
        precedence="default"
      />
      <style>{"@keyframes monitor-colon{0%,100%{opacity:1}50%{opacity:0.2}}"}</style>
      <div
        className="flex shrink-0 flex-col gap-[26px] px-[44px] pt-[34px] pb-[30px] font-['Zen_Maru_Gothic',sans-serif] text-[#3E3836]"
        style={{ width: STAGE_WIDTH, height: STAGE_HEIGHT, transform: `scale(${scale})` }}
      >
        <header className="flex h-[84px] shrink-0 items-center justify-between">
          <span className="flex items-center gap-[20px]">
            <OcfLogo />
            <span className="flex flex-col gap-[2px]">
              <span className="font-[Outfit,'Zen_Maru_Gothic',sans-serif] text-[54px] leading-none font-light tracking-[0.02em] whitespace-nowrap">
                本日の受付状況
              </span>
              <span className="text-[22px] text-[#6E625C]">OCF 地球基地 SITE-24 "SAGITTARIUS"</span>
            </span>
          </span>
          <span className="flex items-center gap-[22px] text-[#1B2238]">
            <span className="flex flex-col items-end gap-[4px]">
              <span className="text-[22px] text-[#5B6B93]">いま</span>
              <span className="text-[24px] font-bold">{formatDate(now)}</span>
            </span>
            <span className="font-[Outfit,sans-serif] text-[84px] leading-none font-extralight">
              {now.getHours()}
              <span style={{ animation: "monitor-colon 2s steps(1) infinite" }}>:</span>
              {String(now.getMinutes()).padStart(2, "0")}
            </span>
          </span>
        </header>

        <main className="grid min-h-0 grow grid-cols-2 gap-[44px]">
          {ATTRACTIONS.map((attraction) => (
            <AttractionPanel
              key={attraction.type}
              attraction={attraction}
              reservations={reservations}
              now={now}
              continuousOperation={
                settings?.find((s) => s.type === attraction.type)?.continuous_operation ?? false
              }
            />
          ))}
        </main>

        <footer className="flex h-[56px] shrink-0 items-center justify-between">
          <span className="flex items-center gap-[30px] text-[26px] font-bold">
            <span className="flex items-center gap-[10px]">
              <StatusIcon status="open" color="#3E3836" size={32} />
              空きあり
            </span>
            <span className="flex items-center gap-[10px]">
              <StatusIcon status="few" color="#3E3836" size={32} />
              残りわずか
            </span>
            <span className="flex items-center gap-[10px] text-[#6E625C]">
              <StatusIcon status="full" color="#A8968A" size={32} />
              満席
            </span>
          </span>
          <span className="flex items-center gap-[14px] text-[28px] font-bold text-[#1B2238]">
            予約・当日の受付は
            <span className="rounded-full bg-[#1B2238] px-[20px] py-[6px] text-[#F6F7FA]">入口の受付</span>へ
          </span>
        </footer>
      </div>
    </div>
  );
}
