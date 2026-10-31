import { DEBRIS_KINDS, type Reservation } from "@/api/types";

/** ミッション「チームプレイヤー」の達成条件(mantleのmissions.goのmissionTeamScoreと同じ) */
export const TEAM_MISSION_SCORE = 200_000;

export type CrewResult = {
  memberId: number;
  /** ユーザー未割り当てのまま遊んだクルーはnull */
  userId: number | null;
  name: string;
  icon: number | undefined;
  score: number;
  /** 命中率(0〜1)。1発も撃っていなければnull */
  hitRate: number | null;
};

export type GroupResult = {
  /** スコアの高い順 */
  crew: CrewResult[];
  teamTotal: number;
  /** クルーの命中率の平均(0〜1)。誰も撃っていなければnull */
  averageHitRate: number | null;
  /** グループで回収したデブリの種類。回収した数の多い順(同数ならコレクションの番号順) */
  debris: string[];
};

function sameLocalDate(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/**
 * 今日いちばん最近プレイを終えたシューティングの予約。statusがdoneになった実際の時刻
 * (done_at)で比べる。done_atが無い予約(done_atを記録する前に終わったもの)は来場予定
 * (visit_at)で代用する。前日の結果を翌朝に出さないよう、今日(表示している端末の日付)に
 * 終わったものに限る。
 */
export function latestFinishedShooting(reservations: Reservation[], now: Date): Reservation | undefined {
  const finishedAt = (r: Reservation) => new Date(r.done_at ?? r.visit_at);
  return reservations
    .filter((r) => r.type === "shooting" && r.status === "done" && sameLocalDate(finishedAt(r), now))
    .sort((a, b) => finishedAt(b).getTime() - finishedAt(a).getTime() || b.id - a.id)[0];
}

/**
 * 予約1件分(メンバーと結果を含む)をリザルト画面に出す形にまとめる。
 * Podが割り当てられていないメンバーは実際にはプレイしていない(score/resultが初期値の
 * まま)ので除く(mantleのミッション判定がpod_id IS NOT NULLを参加の基準にしているのと揃える)。
 */
export function groupResult(reservation: Reservation): GroupResult {
  const players = (reservation.members ?? []).filter((m) => m.pod_id != null);

  const crew: CrewResult[] = players
    .map((m) => {
      const result = m.result ?? {};
      const fired = result.shotsFired ?? 0;
      const hit = result.shotsHit ?? 0;
      return {
        memberId: m.id,
        userId: m.user_id ?? null,
        name: m.user?.name ?? "ゲスト",
        icon: m.user?.icon,
        score: m.score ?? 0,
        hitRate: fired > 0 ? hit / fired : null,
      };
    })
    .sort((a, b) => b.score - a.score || a.memberId - b.memberId);

  const rates = crew.flatMap((c) => (c.hitRate === null ? [] : [c.hitRate]));
  const averageHitRate = rates.length > 0 ? rates.reduce((sum, r) => sum + r, 0) / rates.length : null;

  const counts = new Map<string, number>();
  for (const m of players) {
    for (const kind of DEBRIS_KINDS) {
      const n = m.result?.[kind] ?? 0;
      if (n > 0) counts.set(kind, (counts.get(kind) ?? 0) + n);
    }
  }
  const debris = DEBRIS_KINDS.filter((kind) => counts.has(kind)).sort(
    (a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0),
  );

  return {
    crew,
    teamTotal: crew.reduce((sum, c) => sum + c.score, 0),
    averageHitRate,
    debris,
  };
}
