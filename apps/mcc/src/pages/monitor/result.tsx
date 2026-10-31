import { Fragment, useEffect, useRef, useState, type CSSProperties } from "react";

import { useLatestShootingResult, useOverallRanking } from "@/api/hooks";
import { type Attendee, type RankingEntry, DEBRIS_KINDS, DEBRIS_NAMES } from "@/api/types";
import { DebrisGlyph, OcfLogo, PixelShip, PodIcon, Starfield } from "@/components/monitor/art";

/** 会場モニターの画面サイズ。ブラウザの大きさに合わせて丸ごと拡大縮小する */
const STAGE_W = 1920;
const STAGE_H = 1080;

/** ミッション「チームプレイヤー」の達成条件(mantleのmissionTeamScoreと同じ) */
const TEAM_MISSION_SCORE = 200_000;

/** DEBRIS GETに並べる最大数(枠に収まる数) */
const DEBRIS_SLOTS = 7;

const PIXEL = "'Press Start 2P', 'DotGothic16', monospace";
const DOT = "'DotGothic16', 'Zen Maru Gothic', sans-serif";

const COLOR = {
  ground: "#7C95E6",
  ink: "#1B2238",
  text: "#EEF0F5",
  cream: "#F6EBD3",
  sub: "#9FB3F0",
  peach: "#F2B79A",
  gold: "#D9A85E",
};

const PANEL: CSSProperties = {
  overflow: "hidden",
  boxSizing: "border-box",
  borderRadius: 18,
  background: "rgba(27,34,56,0.55)",
  border: "3px solid rgba(159,179,240,0.35)",
};

const KEYFRAMES = `
@keyframes twinkle{0%{opacity:1}100%{opacity:0.2}}
@keyframes stamp{0%{opacity:0;transform:scale(2)}70%{opacity:1;transform:scale(0.96)}100%{opacity:1;transform:scale(1)}}
@keyframes rise{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
@keyframes slidein{from{opacity:0;transform:translateX(40px)}to{opacity:1;transform:none}}
@keyframes fly{0%{transform:translateX(-140px)}100%{transform:translateX(1900px)}}
@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
@keyframes fill{from{width:0}to{width:var(--fill)}}
@keyframes scan{from{background-position:0 0}to{background-position:0 12px}}
@media (prefers-reduced-motion: reduce){*{animation-duration:0.01s !important;animation-delay:0s !important;animation-iteration-count:1 !important}}
`;

function ordinal(n: number) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}TH`;
  return `${n}${({ 1: "ST", 2: "ND", 3: "RD" } as Record<number, string>)[n % 10] ?? "TH"}`;
}

function pad(value: number | string, width: number) {
  return String(value).padStart(width, "0");
}

/** 命中率(%)。1発も撃っていなければnull */
function hitRate(result: Attendee["result"]) {
  const fired = result?.shotsFired ?? 0;
  if (fired <= 0) return null;
  return Math.round(((result?.shotsHit ?? 0) / fired) * 100);
}

/** 画面をブラウザに収める倍率 */
function useFitScale() {
  const calc = () => Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
  const [scale, setScale] = useState(calc);
  useEffect(() => {
    const onResize = () => setScale(calc());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return scale;
}

/**
 * スコアのカウントアップの進み具合(0〜1、ease-out)。runKeyが変わる
 * (=次のグループのリザルトに切り替わる)たびに0から数え直す。skipで最後まで飛ばす。
 */
function useCountUp(runKey: number | undefined) {
  const [progress, setProgress] = useState(0);
  const frame = useRef(0);

  useEffect(() => {
    if (runKey === undefined) return;
    const start = performance.now() + 500;
    const duration = 1800;
    const step = (now: number) => {
      const k = Math.max(0, Math.min(1, (now - start) / duration));
      setProgress(k);
      if (k < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [runKey]);

  const eased = progress >= 1 ? 1 : 1 - Math.pow(1 - progress, 3);
  const skip = () => {
    cancelAnimationFrame(frame.current);
    setProgress(1);
  };
  return { eased, skip };
}

export function ResultMonitorPage() {
  const scale = useFitScale();
  const result = useLatestShootingResult();
  const ranking = useOverallRanking(5);

  const reservation = result.data ?? undefined;
  const { eased, skip } = useCountUp(reservation?.id);
  const count = (value: number, width: number) => pad(Math.round(value * eased), width);

  // Podを割り当てられたメンバーだけが実際にプレイしている(mantleのjudgeMissionsと同じ判定)
  const players = (reservation?.members ?? [])
    .filter((m) => m.pod_id != null)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const teamTotal = players.reduce((sum, m) => sum + (m.score ?? 0), 0);
  const rates = players.map((m) => hitRate(m.result)).filter((r): r is number => r !== null);
  const averageRate = rates.length > 0 ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) : null;

  const debrisCounts = DEBRIS_KINDS.map((kind) => ({
    kind,
    count: players.reduce((sum, m) => sum + (m.result?.[kind] ?? 0), 0),
  })).filter((d) => d.count > 0);
  const debrisTotal = debrisCounts.reduce((sum, d) => sum + d.count, 0);
  const debrisShown = [...debrisCounts].sort((a, b) => b.count - a.count).slice(0, DEBRIS_SLOTS);

  const daily = ranking.data?.daily ?? [];
  const todayHigh = daily[0]?.high_score;

  const missionRest = Math.max(0, TEAM_MISSION_SCORE - teamTotal);
  const missionFill = `${Math.min(100, (teamTotal / TEAM_MISSION_SCORE) * 100)}%`;

  return (
    <div style={{ position: "fixed", inset: 0, overflow: "hidden", background: COLOR.ground }}>
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=DotGothic16&family=Press+Start+2P&display=swap"
        precedence="default"
      />
      <style>{KEYFRAMES}</style>
      <div
        onClick={skip}
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: STAGE_W,
          height: STAGE_H,
          transform: `translate(-50%, -50%) scale(${scale})`,
          boxSizing: "border-box",
          padding: 36,
          background: COLOR.ground,
          color: COLOR.text,
          fontFamily: DOT,
          // mccのTailwindの下地(line-height: 1.5)だと行が高くなって下の案内文がはみ出すので、デザインと同じnormalに戻す
          lineHeight: "normal",
          overflow: "hidden",
          cursor: "default",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "radial-gradient(rgba(27,34,56,0.14) 1.5px, transparent 1.8px) 0 0 / 8px 8px",
            pointerEvents: "none",
          }}
        />
        <div
          style={{
            position: "relative",
            height: "100%",
            boxSizing: "border-box",
            border: `18px solid ${COLOR.ink}`,
            borderRadius: 34,
            background: COLOR.ink,
            boxShadow: "0 10px 0 rgba(27,34,56,0.45)",
          }}
        >
          <div
            style={{
              position: "relative",
              height: "100%",
              overflow: "hidden",
              borderRadius: 16,
              background: "linear-gradient(180deg, #18214F 0%, #212F80 55%, #2B42A3 100%)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              padding: "24px 40px 20px",
              boxSizing: "border-box",
              gap: 16,
            }}
          >
            <Starfield />
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: "repeating-linear-gradient(rgba(255,255,255,0.045) 0 2px, transparent 2px 6px)",
                pointerEvents: "none",
                animation: "scan 1.4s linear infinite",
              }}
            />
            <div
              style={{
                position: "absolute",
                top: 150,
                left: 0,
                animation: "fly 14s linear infinite",
                pointerEvents: "none",
                opacity: 0.8,
              }}
            >
              <PixelShip cell={3} />
            </div>

            <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <OcfLogo size={54} />
                <span style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span style={{ fontFamily: PIXEL, fontSize: 20, color: COLOR.cream }}>RESULT</span>
                  <span style={{ fontSize: 20, color: COLOR.sub }}>デブリ回収ミッション · 人事部</span>
                </span>
              </span>
              <span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                <span style={{ fontFamily: PIXEL, fontSize: 18, color: COLOR.sub }}>TODAY HIGH SCORE</span>
                <span style={{ fontFamily: PIXEL, fontSize: 26, color: COLOR.cream }}>{pad(todayHigh ?? 0, 6)}</span>
              </span>
              <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 10 }}>
                <span style={{ fontFamily: PIXEL, fontSize: 18, color: COLOR.sub }}>GROUP</span>
                <span style={{ fontFamily: PIXEL, fontSize: 26, color: COLOR.cream }}>
                  {reservation ? `G-${pad(reservation.id, 3)}` : "-----"}
                  {reservation && (
                    <span style={{ fontFamily: DOT, fontSize: 22, color: COLOR.sub, marginLeft: 14 }}>
                      {players.length}人
                    </span>
                  )}
                </span>
              </span>
            </div>

            {reservation ? (
              // グループが切り替わったら登場アニメーションを最初からやり直す
              <Fragment key={reservation.id}>
                <div style={{ position: "relative", display: "flex", justifyContent: "center", alignItems: "center", gap: 40, height: 76, flexShrink: 0 }}>
                  <span style={{ animation: "bob 1.8s ease-in-out infinite" }}>
                    <PixelShip cell={4} />
                  </span>
                  <span
                    style={{
                      fontFamily: PIXEL,
                      fontSize: 60,
                      lineHeight: 1,
                      color: COLOR.cream,
                      whiteSpace: "nowrap",
                      textShadow: `0 5px 0 ${COLOR.ground}, 0 10px 0 ${COLOR.ink}`,
                      animation: "stamp 0.55s ease-out 0.2s both",
                    }}
                  >
                    MISSION COMPLETE!
                  </span>
                  <span style={{ animation: "bob 1.8s ease-in-out 0.9s infinite", transform: "scaleX(-1)" }}>
                    <PixelShip cell={4} />
                  </span>
                </div>

                <div style={{ position: "relative", flex: "0 0 430px", display: "grid", gridTemplateColumns: "620px 1fr", gap: 28 }}>
                  <div style={{ ...PANEL, display: "flex", flexDirection: "column", gap: 14, padding: "22px 28px" }}>
                    <span style={{ fontFamily: PIXEL, fontSize: 20, color: COLOR.sub }}>TEAM TOTAL</span>
                    <span style={{ fontFamily: PIXEL, fontSize: 72, lineHeight: 1, color: COLOR.peach, textShadow: `6px 6px 0 ${COLOR.ink}` }}>
                      {count(teamTotal, 7)}
                    </span>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
                      <Stat label="平均命中率" value={averageRate === null ? "--" : `${averageRate}%`} />
                      <Stat label="回収" value={String(debrisTotal)} />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: "auto" }}>
                      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        <span style={{ fontSize: 26 }}>ミッション「チームプレイヤー」</span>
                        <span style={{ fontSize: 20, color: COLOR.sub }}>
                          チーム合計 {TEAM_MISSION_SCORE.toLocaleString("ja-JP")}点 で達成
                        </span>
                      </div>
                      <div style={{ height: 26, border: `3px solid ${COLOR.sub}`, borderRadius: 6, padding: 3, boxSizing: "border-box" }}>
                        <div
                          style={
                            {
                              "--fill": missionFill,
                              height: "100%",
                              width: missionFill,
                              background: `repeating-linear-gradient(90deg, ${COLOR.peach} 0 14px, transparent 14px 18px)`,
                              animation: "fill 1.8s steps(24) 0.6s both",
                            } as CSSProperties
                          }
                        />
                      </div>
                      <span style={{ fontSize: 20, color: COLOR.sub }}>
                        {missionRest > 0
                          ? `あと ${missionRest.toLocaleString("ja-JP")}点。次はチーム全員で狙おう`
                          : "達成！ チーム全員のミッションに記録されました"}
                      </span>
                    </div>
                  </div>

                  <div style={{ ...PANEL, display: "flex", flexDirection: "column", justifyContent: "center", gap: 10, padding: "16px 22px" }}>
                    <div style={{ ...PLAYER_GRID, padding: "0 31px", fontFamily: PIXEL, fontSize: 16, color: COLOR.sub }}>
                      <span>PLACE</span>
                      <span />
                      <span>NAME</span>
                      <span style={{ textAlign: "right" }}>SCORE</span>
                      <span style={{ textAlign: "right" }}>HIT</span>
                    </div>
                    {players.map((member, i) => (
                      <PlayerRow key={member.id} place={i + 1} member={member} score={count(member.score ?? 0, 6)} />
                    ))}
                  </div>
                </div>

                <div style={{ position: "relative", display: "grid", gridTemplateColumns: "620px 1fr", gap: 28, flex: "0 0 236px" }}>
                  <TodayRanking entries={daily} />
                  <div style={{ ...PANEL, display: "flex", flexDirection: "column", gap: 18, padding: "18px 26px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                      <span style={{ fontFamily: PIXEL, fontSize: 16, color: COLOR.sub }}>DEBRIS GET</span>
                      <span style={{ fontSize: 20, color: COLOR.sub }}>グループで回収したデブリ</span>
                    </div>
                    {debrisShown.length > 0 ? (
                      <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 6 }}>
                        {debrisShown.map(({ kind }, i) => (
                          <span
                            key={kind}
                            style={{
                              position: "relative",
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              gap: 10,
                              width: 142,
                              animation: `rise 0.4s ease-out ${(2.4 + i * 0.12).toFixed(2)}s both`,
                            }}
                          >
                            <span style={{ ...TILE, width: 96, height: 96, borderRadius: 16 }}>
                              <DebrisGlyph kind={kind} size={72} />
                            </span>
                            <span style={{ fontSize: 17, whiteSpace: "nowrap", maxWidth: 142, overflow: "hidden", textOverflow: "ellipsis" }}>
                              {DEBRIS_NAMES[kind]}
                            </span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span style={{ margin: "auto", fontSize: 24, color: COLOR.sub }}>今回はデブリを回収できませんでした</span>
                    )}
                  </div>
                </div>
              </Fragment>
            ) : (
              <div style={{ position: "relative", flex: 1, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 32, color: COLOR.sub }}>
                {result.isError ? result.error.message : result.isPending ? "" : "まだ終わったグループがありません"}
              </div>
            )}

            <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between", height: 40, flexShrink: 0 }}>
              <span style={{ fontSize: 24, color: COLOR.cream }}>
                ミッションとコレクションは、スマホの{" "}
                <span style={{ color: COLOR.ink, background: COLOR.peach, borderRadius: 6, padding: "2px 10px" }}>Pod設定</span>{" "}
                で見られます
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const PLAYER_GRID: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "130px 96px 1fr 320px 170px",
};

const TILE: CSSProperties = {
  boxSizing: "border-box",
  border: `3px solid ${COLOR.ink}`,
  background: "#DDE2EE",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 12,
        padding: "12px 0",
        border: "3px solid rgba(159,179,240,0.4)",
        borderRadius: 12,
      }}
    >
      <span style={{ fontSize: 22, color: COLOR.sub }}>{label}</span>
      <span style={{ fontFamily: PIXEL, fontSize: 30 }}>{value}</span>
    </span>
  );
}

function PlayerRow({ place, member, score }: { place: number; member: Attendee; score: string }) {
  const top = place === 1;
  const rate = hitRate(member.result);
  return (
    <div
      style={{
        ...PLAYER_GRID,
        alignItems: "center",
        // 5人以上のときは行を詰めて枠に収める
        flex: "0 1 72px",
        minHeight: 0,
        padding: "0 28px",
        borderRadius: 14,
        background: top ? "rgba(217,168,94,0.14)" : "rgba(124,149,230,0.12)",
        border: top ? `3px solid ${COLOR.gold}` : "3px solid rgba(159,179,240,0.35)",
        animation: `slidein 0.5s ease-out ${(0.6 + (place - 1) * 0.35).toFixed(2)}s both`,
      }}
    >
      <span style={{ fontFamily: PIXEL, fontSize: 30, color: top ? COLOR.gold : COLOR.text }}>{ordinal(place)}</span>
      <span style={{ ...TILE, width: 62, height: 62, borderRadius: 14 }}>
        <PodIcon index={member.user?.icon} size={46} />
      </span>
      <span style={{ minWidth: 0, fontSize: 42, color: top ? COLOR.gold : COLOR.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {member.user?.name ?? "ゲスト"}
      </span>
      <span
        style={{
          fontFamily: PIXEL,
          fontSize: 36,
          color: top ? COLOR.peach : COLOR.cream,
          textAlign: "right",
          textShadow: `4px 4px 0 ${COLOR.ink}`,
        }}
      >
        {score}
      </span>
      <span style={{ fontFamily: PIXEL, fontSize: 24, textAlign: "right" }}>{rate === null ? "--" : `${rate}%`}</span>
    </div>
  );
}

function TodayRanking({ entries }: { entries: RankingEntry[] }) {
  return (
    <div style={{ ...PANEL, display: "flex", flexDirection: "column", gap: 4, padding: "16px 18px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "0 16px 6px" }}>
        <span style={{ fontFamily: PIXEL, fontSize: 16, color: COLOR.sub }}>TODAY'S RANKING</span>
        <span style={{ fontSize: 20, color: COLOR.sub }}>個人デイリー</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
        {entries.length === 0 && (
          <span style={{ padding: "0 16px", fontSize: 22, color: COLOR.sub }}>今日の記録はまだありません</span>
        )}
        {entries.slice(0, 5).map((entry) => {
          const color = entry.rank === 1 ? COLOR.gold : COLOR.text;
          return (
            <div
              key={entry.id}
              style={{ display: "grid", gridTemplateColumns: "90px 1fr 200px", alignItems: "center", height: 36, padding: "0 16px" }}
            >
              <span style={{ fontFamily: PIXEL, fontSize: 18, color }}>{ordinal(entry.rank)}</span>
              <span style={{ fontSize: 26, color, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{entry.name}</span>
              <span style={{ fontFamily: PIXEL, fontSize: 20, color, textAlign: "right" }}>{pad(entry.high_score, 6)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
