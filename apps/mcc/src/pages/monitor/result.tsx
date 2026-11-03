import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useSearchParams } from "react-router";

import { useOverallRanking, useReservation, useReservations } from "@/api/hooks";
import { DEBRIS_NAMES, type RankingEntry, rankingEntryKey } from "@/api/types";
import { DebrisGlyph, OcfLogo, PixelShip, PodIcon, Starfield } from "@/components/monitor/pixel-art";
import { type CrewResult, type GroupResult, TEAM_MISSION_SCORE, groupResult, latestFinishedShooting } from "@/lib/result";
import { STAGE_HEIGHT, STAGE_WIDTH, useStageScale } from "@/lib/stage";

/** デブリのタイルを並べられる数。これより多いときは最後のタイルを「+N」にする */
const VISIBLE_DEBRIS = 7;
/** 予約・ランキングを取り直す間隔。プレイが終わってから画面が切り替わるまでの最大の遅れ */
const REFETCH_MS = 10_000;

const PIXEL = "font-['Press_Start_2P','DotGothic16',monospace]";
const DOT = "font-['DotGothic16','Zen_Maru_Gothic',sans-serif]";
const PANEL = "min-h-0 overflow-hidden rounded-[18px] border-3 border-[rgba(159,179,240,0.35)] bg-[rgba(27,34,56,0.55)]";

const KEYFRAMES = `
@keyframes result-twinkle{0%{opacity:1}100%{opacity:0.2}}
@keyframes result-stamp{0%{opacity:0;transform:scale(2)}70%{opacity:1;transform:scale(0.96)}100%{opacity:1;transform:scale(1)}}
@keyframes result-rise{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
@keyframes result-slidein{from{opacity:0;transform:translateX(40px)}to{opacity:1;transform:none}}
@keyframes result-fly{0%{transform:translateX(-140px)}100%{transform:translateX(1900px)}}
@keyframes result-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
@keyframes result-fill{from{width:0}to{width:var(--fill)}}
@keyframes result-scan{from{background-position:0 0}to{background-position:0 12px}}
@media (prefers-reduced-motion: reduce){.result-stage *{animation-duration:0.01s !important;animation-delay:0s !important;animation-iteration-count:1 !important}}
`;

function pad(n: number, width: number) {
  return String(Math.max(0, Math.round(n))).padStart(width, "0");
}

function place(rank: number) {
  const suffix = rank % 100 >= 11 && rank % 100 <= 13 ? "TH" : (["TH", "ST", "ND", "RD"][rank % 10] ?? "TH");
  return `${rank}${suffix}`;
}

function percent(rate: number | null) {
  return rate === null ? "—" : `${Math.round(rate * 100)}%`;
}

/**
 * スコアのカウントアップの進み具合(0→1、ease-out)。表示を始めてから0.5秒待って1.8秒で数え上げる。
 * skipを呼ぶとすぐ最後の値にする。動きを減らす設定の端末では最初から1。
 */
function useCountUp() {
  const [k, setK] = useState(() => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 0));
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now() + 500;
    let frame = 0;
    const step = (t: number) => {
      const linear = Math.min(1, Math.max(0, (t - start) / 1800));
      setK((prev) => Math.max(prev, linear));
      if (linear < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);
  const eased = k >= 1 ? 1 : 1 - Math.pow(1 - k, 3);
  return { progress: eased, skip: () => setK(1) };
}

function Frame({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      // 行の高さはデザイン(ブラウザ既定のnormal)に合わせる。Tailwindの既定(1.5)だと縦に収まらない
      className={`result-stage relative box-border overflow-hidden bg-[#7C95E6] p-[36px] leading-[1.2] text-[#EEF0F5] ${DOT}`}
      style={{ width: STAGE_WIDTH, height: STAGE_HEIGHT }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(27,34,56,0.14)_1.5px,transparent_1.8px)] bg-size-[8px_8px]" />
      <div className="relative box-border h-full rounded-[34px] border-[18px] border-[#1B2238] bg-[#1B2238] shadow-[0_10px_0_rgba(27,34,56,0.45)]">
        <div className="relative box-border flex h-full flex-col justify-between gap-[16px] overflow-hidden rounded-[16px] bg-[linear-gradient(180deg,#18214F_0%,#212F80_55%,#2B42A3_100%)] px-[40px] pt-[24px] pb-[20px]">
          <Starfield width={1812} height={972} />
          <div
            className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(rgba(255,255,255,0.045)_0_2px,transparent_2px_6px)]"
            style={{ animation: "result-scan 1.4s linear infinite" }}
          />
          <div
            className="pointer-events-none absolute top-[150px] left-0 opacity-80"
            style={{ animation: "result-fly 14s linear infinite" }}
          >
            <PixelShip dot={3} />
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

function Header({ todayHigh, group }: { todayHigh: RankingEntry | undefined; group?: { code: string; size: number } }) {
  return (
    <div className="relative flex items-center justify-between">
      <span className="flex items-center gap-[16px]">
        <OcfLogo size={54} color="#F6EBD3" />
        <span className="flex flex-col gap-[6px]">
          <span className={`${PIXEL} text-[20px] text-[#F6EBD3]`}>RESULT</span>
          <span className="text-[20px] text-[#9FB3F0]">BLAST THE SKY · 人事部</span>
        </span>
      </span>
      <span className="flex flex-col items-center gap-[10px]">
        <span className={`${PIXEL} text-[18px] text-[#9FB3F0]`}>TODAY HIGH SCORE</span>
        <span className={`${PIXEL} text-[26px] text-[#F6EBD3]`}>
          {todayHigh ? pad(Number(todayHigh.high_score), 6) : "------"}
        </span>
      </span>
      <span className="flex min-w-[220px] flex-col items-end gap-[10px]">
        {group && (
          <>
            <span className={`${PIXEL} text-[18px] text-[#9FB3F0]`}>GROUP</span>
            <span className={`${PIXEL} text-[26px] text-[#F6EBD3]`}>
              {group.code}
              <span className={`${DOT} ml-[14px] text-[22px] text-[#9FB3F0]`}>{group.size}人</span>
            </span>
          </>
        )}
      </span>
    </div>
  );
}

function Banner({ text }: { text: string }) {
  return (
    <div className="relative flex h-[76px] shrink-0 items-center justify-center gap-[40px]">
      <span style={{ animation: "result-bob 1.8s ease-in-out infinite" }}>
        <PixelShip dot={4} />
      </span>
      <span
        className={`${PIXEL} text-[60px] leading-none whitespace-nowrap text-[#F6EBD3] [text-shadow:0_5px_0_#7C95E6,0_10px_0_#1B2238]`}
        style={{ animation: "result-stamp 0.55s ease-out 0.2s both" }}
      >
        {text}
      </span>
      <span className="-scale-x-100">
        <span className="block" style={{ animation: "result-bob 1.8s ease-in-out 0.9s infinite" }}>
          <PixelShip dot={4} />
        </span>
      </span>
    </div>
  );
}

/**
 * ミッション達成時の案内。mantleのjudgeMissionsはuser_idの無いメンバー(ゲスト)を
 * 飛ばすので、ゲストのPod設定には記録されない。全員登録済みのときだけ「全員」と言う。
 */
function achievedMessage(crew: CrewResult[]) {
  const registered = crew.filter((c) => c.userId !== null).length;
  if (registered === crew.length) return "達成！ クルー全員のPod設定に記録しました";
  if (registered > 0) return "達成！ 登録済みのクルーのPod設定に記録しました";
  return "達成！ アプリに登録すると記録が残せます";
}

function TeamPanel({ result, progress }: { result: GroupResult; progress: number }) {
  const achieved = result.teamTotal >= TEAM_MISSION_SCORE;
  const fill = `${Math.min(100, (result.teamTotal / TEAM_MISSION_SCORE) * 100)}%`;
  return (
    <div className={`box-border flex flex-col gap-[14px] px-[28px] py-[22px] ${PANEL}`}>
      <span className={`${PIXEL} text-[20px] text-[#9FB3F0]`}>TEAM TOTAL</span>
      <span className={`${PIXEL} text-[72px] leading-none text-[#F2B79A] [text-shadow:6px_6px_0_#1B2238]`}>
        {pad(result.teamTotal * progress, 7)}
      </span>
      <div className="grid grid-cols-2 gap-[12px]">
        <Stat label="平均命中率" value={percent(result.averageHitRate)} />
        <Stat label="回収" value={String(result.debris.length)} />
      </div>
      <div className="mt-auto flex flex-col gap-[10px]">
        <div className="flex flex-col gap-[4px]">
          <span className="text-[26px]">ミッション「チームプレイヤー」</span>
          <span className="text-[20px] text-[#9FB3F0]">
            チーム合計 {TEAM_MISSION_SCORE.toLocaleString("ja-JP")}点 で達成
          </span>
        </div>
        <div className="box-border h-[26px] rounded-[6px] border-3 border-[#9FB3F0] p-[3px]">
          <div
            className="h-full bg-[repeating-linear-gradient(90deg,#F2B79A_0_14px,transparent_14px_18px)]"
            style={{ "--fill": fill, width: fill, animation: "result-fill 1.8s steps(24) 0.6s both" } as CSSProperties}
          />
        </div>
        <span className={`text-[20px] ${achieved ? "text-[#F2B79A]" : "text-[#9FB3F0]"}`}>
          {achieved
            ? achievedMessage(result.crew)
            : `あと ${(TEAM_MISSION_SCORE - result.teamTotal).toLocaleString("ja-JP")}点。次はチーム全員で狙おう`}
        </span>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex flex-col items-center gap-[12px] rounded-[12px] border-3 border-[rgba(159,179,240,0.4)] py-[12px]">
      <span className="text-[22px] text-[#9FB3F0]">{label}</span>
      <span className={`${PIXEL} text-[30px]`}>{value}</span>
    </span>
  );
}

const CREW_GRID = "grid grid-cols-[130px_96px_minmax(0,1fr)_320px_170px]";

function CrewPanel({ crew, progress }: { crew: CrewResult[]; progress: number }) {
  return (
    <div className={`box-border flex flex-col justify-center gap-[10px] px-[22px] py-[16px] ${PANEL}`}>
      <div className={`${CREW_GRID} px-[31px] ${PIXEL} text-[16px] text-[#9FB3F0]`}>
        <span>PLACE</span>
        <span />
        <span>NAME</span>
        <span className="text-right">SCORE</span>
        <span className="text-right">HIT</span>
      </div>
      {crew.map((c, i) => {
        const top = i === 0;
        return (
          <div
            key={c.memberId}
            // 5人以上のときは行を詰めて枠に収める
            className={`${CREW_GRID} min-h-0 flex-[0_1_72px] items-center rounded-[14px] border-3 px-[28px] ${
              top
                ? "border-[#D9A85E] bg-[rgba(217,168,94,0.14)]"
                : "border-[rgba(159,179,240,0.35)] bg-[rgba(124,149,230,0.12)]"
            }`}
            style={{ animation: `result-slidein 0.5s ease-out ${0.6 + i * 0.35}s both` }}
          >
            <span className={`${PIXEL} text-[30px] ${top ? "text-[#D9A85E]" : "text-[#EEF0F5]"}`}>{place(i + 1)}</span>
            <span className="box-border flex size-[62px] items-center justify-center rounded-[14px] border-3 border-[#1B2238] bg-[#DDE2EE]">
              <PodIcon icon={c.icon} size={46} />
            </span>
            <span
              className={`overflow-hidden text-[42px] text-ellipsis whitespace-nowrap ${top ? "text-[#D9A85E]" : "text-[#EEF0F5]"}`}
            >
              {c.name}
            </span>
            <span
              className={`${PIXEL} text-right text-[36px] [text-shadow:4px_4px_0_#1B2238] ${top ? "text-[#F2B79A]" : "text-[#F6EBD3]"}`}
            >
              {pad(c.score * progress, 6)}
            </span>
            <span className={`${PIXEL} text-right text-[24px]`}>{percent(c.hitRate)}</span>
          </div>
        );
      })}
    </div>
  );
}

function DailyRankingPanel({ daily, highlight }: { daily: RankingEntry[] | undefined; highlight: Set<string> }) {
  return (
    <div className={`box-border flex flex-col gap-[4px] px-[18px] py-[16px] ${PANEL}`}>
      <div className="flex items-baseline justify-between px-[16px] pb-[6px]">
        <span className={`${PIXEL} text-[16px] text-[#9FB3F0]`}>TODAY&apos;S RANKING</span>
        <span className="text-[20px] text-[#9FB3F0]">個人デイリー</span>
      </div>
      {daily && daily.length > 0 ? (
        <div className="flex flex-col overflow-hidden">
          {daily.slice(0, 5).map((entry) => {
            const color = entry.rank === 1 ? "text-[#D9A85E]" : highlight.has(rankingEntryKey(entry)) ? "text-[#F2B79A]" : "text-[#EEF0F5]";
            return (
              <div key={rankingEntryKey(entry)} className="grid h-[36px] grid-cols-[90px_minmax(0,1fr)_200px] items-center px-[16px]">
                <span className={`${PIXEL} text-[18px] ${color}`}>{place(entry.rank)}</span>
                <span className={`overflow-hidden text-[26px] text-ellipsis whitespace-nowrap ${color}`}>{entry.name}</span>
                <span className={`${PIXEL} text-right text-[20px] ${color}`}>{pad(Number(entry.high_score), 6)}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <span className="px-[16px] pt-[8px] text-[24px] text-[#9FB3F0]">
          {daily ? "今日の記録はまだありません" : "読み込み中…"}
        </span>
      )}
    </div>
  );
}

function DebrisPanel({ debris }: { debris: string[] }) {
  const overflow = debris.length > VISIBLE_DEBRIS;
  const shown = overflow ? debris.slice(0, VISIBLE_DEBRIS - 1) : debris;
  return (
    <div className={`box-border flex flex-col gap-[18px] px-[26px] py-[18px] ${PANEL}`}>
      <div className="flex items-baseline justify-between">
        <span className={`${PIXEL} text-[16px] text-[#9FB3F0]`}>DEBRIS GET</span>
        <span className="text-[20px] text-[#9FB3F0]">グループで回収したデブリ</span>
      </div>
      {debris.length > 0 ? (
        <div className="flex justify-between pt-[6px]">
          {shown.map((kind, i) => (
            <DebrisTile key={kind} delay={2.4 + i * 0.12} label={DEBRIS_NAMES[kind as keyof typeof DEBRIS_NAMES] ?? kind}>
              <DebrisGlyph kind={kind} size={72} />
            </DebrisTile>
          ))}
          {overflow && (
            <DebrisTile delay={2.4 + shown.length * 0.12} label="ほかにも">
              <span className={`${PIXEL} text-[26px] text-[#1B2238]`}>+{debris.length - shown.length}</span>
            </DebrisTile>
          )}
        </div>
      ) : (
        <span className="pt-[18px] text-[26px] text-[#9FB3F0]">
          今回はデブリを回収できませんでした。次は狙って撃ち落とそう
        </span>
      )}
    </div>
  );
}

function DebrisTile({ delay, label, children }: { delay: number; label: string; children: ReactNode }) {
  return (
    <span
      className="relative flex w-[142px] flex-col items-center gap-[10px]"
      style={{ animation: `result-rise 0.4s ease-out ${delay.toFixed(2)}s both` }}
    >
      <span className="box-border flex size-[96px] items-center justify-center rounded-[16px] border-3 border-[#1B2238] bg-[#DDE2EE]">
        {children}
      </span>
      <span className="max-w-[142px] overflow-hidden text-[17px] text-ellipsis whitespace-nowrap text-[#EEF0F5]">{label}</span>
    </span>
  );
}

function Footer() {
  return (
    <div className="relative flex h-[40px] shrink-0 items-center justify-between">
      <span className="text-[24px] text-[#F6EBD3]">
        ミッションとコレクションは、スマホの{" "}
        <span className="rounded-[6px] bg-[#F2B79A] px-[10px] py-[2px] text-[#1B2238]">Pod設定</span> で見られます
      </span>
    </div>
  );
}

function ResultScreen({
  code,
  result,
  daily,
}: {
  code: string;
  result: GroupResult;
  daily: RankingEntry[] | undefined;
}) {
  const { progress, skip } = useCountUp();
  // 今日のランキングに入ったこのグループのクルーを目立たせる
  // 今回のクルーをデイリーランキングで強調する(ゲストはクルーのIDで載る)
  const highlight = new Set(
    result.crew.map((c) => rankingEntryKey(c.userId === null ? { id: c.memberId, guest: true } : { id: c.userId })),
  );
  return (
    <Frame onClick={skip}>
      <Header todayHigh={daily?.[0]} group={{ code, size: result.crew.length }} />
      <Banner text="MISSION COMPLETE!" />
      <div className="relative grid min-h-0 flex-[0_0_430px] grid-cols-[620px_1fr] grid-rows-[minmax(0,1fr)] gap-[28px]">
        <TeamPanel result={result} progress={progress} />
        <CrewPanel crew={result.crew} progress={progress} />
      </div>
      <div className="relative grid min-h-0 flex-[0_0_236px] grid-cols-[620px_1fr] grid-rows-[minmax(0,1fr)] gap-[28px]">
        <DailyRankingPanel daily={daily} highlight={highlight} />
        <DebrisPanel debris={result.debris} />
      </div>
      <Footer />
    </Frame>
  );
}

function WaitingScreen({ daily, message }: { daily: RankingEntry[] | undefined; message: string }) {
  return (
    <Frame>
      <Header todayHigh={daily?.[0]} />
      <div className="relative flex grow flex-col items-center justify-center gap-[40px]">
        <span style={{ animation: "result-bob 1.8s ease-in-out infinite" }}>
          <PixelShip dot={8} />
        </span>
        <span className={`${PIXEL} text-[44px] text-[#F6EBD3] [text-shadow:0_5px_0_#7C95E6,0_10px_0_#1B2238]`}>
          STAND BY
        </span>
        <span className="text-[34px] text-[#C9D1E6]">{message}</span>
      </div>
      <div className="relative grid min-h-0 flex-[0_0_236px] grid-cols-[620px_1fr] grid-rows-[minmax(0,1fr)] gap-[28px]">
        <DailyRankingPanel daily={daily} highlight={new Set<string>()} />
        <div className={`box-border flex flex-col justify-center gap-[12px] px-[32px] ${PANEL}`}>
          <span className={`${PIXEL} text-[16px] text-[#9FB3F0]`}>NEXT MISSION</span>
          <span className="text-[30px]">プレイが終わると、グループ全員のスコアがここに出ます</span>
          <span className="text-[22px] text-[#9FB3F0]">予約・当日の受付は入口の受付へ</span>
        </div>
      </div>
      <Footer />
    </Frame>
  );
}

function useToday() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/**
 * 会場モニターのスコアリザルト。今日いちばん最近プレイを終えたシューティングの
 * グループの結果を出す(?id=123 でグループを指定して固定できる)。
 * 予約とランキングは10秒ごとに取り直し、新しいグループが終わると自動で切り替わる。
 */
export function ResultMonitorPage() {
  const scale = useStageScale();
  const today = useToday();
  const [params] = useSearchParams();
  const pinnedId = Number(params.get("id")) || undefined;

  const reservations = useReservations(pinnedId ? undefined : REFETCH_MS);
  const latest = pinnedId || !reservations.data ? undefined : latestFinishedShooting(reservations.data, today);
  const targetId = pinnedId ?? latest?.id;

  const detail = useReservation(targetId ?? 0, { refetchInterval: REFETCH_MS, enabled: targetId !== undefined });
  const ranking = useOverallRanking(5);
  const daily = ranking.data?.daily;

  // 予約を切り替えた直後に前のグループのデータを出さないよう、idが一致するときだけ使う
  const reservation = detail.data && detail.data.id === targetId ? detail.data : undefined;
  const result = reservation?.type === "shooting" ? groupResult(reservation) : undefined;

  let screen: ReactNode;
  if (result && reservation && result.crew.length > 0) {
    screen = (
      // グループが変わったら作り直して、演出(カウントアップ・登場アニメーション)を最初から流す
      <ResultScreen
        key={reservation.id}
        code={`G-${String(reservation.id).padStart(3, "0")}`}
        result={result}
        daily={daily}
      />
    );
  } else {
    const loading = (targetId === undefined && reservations.isPending) || (targetId !== undefined && detail.isPending);
    const error = reservations.error ?? detail.error;
    const message = error
      ? `結果を読み込めませんでした（${error.message}）`
      : loading
        ? "結果を読み込んでいます…"
        : reservation && reservation.type !== "shooting"
          ? "この予約はシューティングではありません"
          : "次のグループの結果を待っています";
    screen = <WaitingScreen daily={daily} message={message} />;
  }

  return (
    <div className="fixed inset-0 flex items-center justify-center overflow-hidden bg-[#1B2238]">
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=DotGothic16&family=Press+Start+2P&display=swap"
        precedence="default"
      />
      <style>{KEYFRAMES}</style>
      <div className="shrink-0" style={{ transform: `scale(${scale})` }}>
        {screen}
      </div>
    </div>
  );
}
