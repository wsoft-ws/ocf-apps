import { z } from "zod";

export const userSchema = z.object({
  id: z.number(),
  name: z.string(),
  /** ランキングに出すPodアイコンの番号(0〜10、geofrontのPOD_ICONSの並び順) */
  icon: z.number(),
  high_score: z.string(),
  ranked: z.boolean(),
  warhead: z.number(),
});
export type User = z.infer<typeof userSchema>;

/** 特殊弾頭の種類(0~3)の表示名 */
export const WARHEAD_NAMES = ["Heavy", "Spread", "Linear", "Magnetic"] as const;

export const usersListSchema = z.array(userSchema);

/** ランキングの1行。high_scoreはmantleが文字列で返す(int64のオーバーフロー回避)。 */
const rankingEntrySchema = z.object({
  rank: z.number(),
  id: z.number(),
  name: z.string(),
  high_score: z.string(),
  icon: z.number(),
});
export type RankingEntry = z.infer<typeof rankingEntrySchema>;

/** 運営向けの全体ランキング(GET /api/ranking)。総合と今日(JST)のベスト、掲載人数。 */
export const overallRankingSchema = z.object({
  overall: z.array(rankingEntrySchema),
  daily: z.array(rankingEntrySchema),
  total: z.number(),
});

/** コレクションのデブリの種類名(mantleのcollection.goと同じ14種、この順がNo.01〜14) */
export const DEBRIS_KINDS = [
  "antenna",
  "battery",
  "pod",
  "supply",
  "solar",
  "xenon",
  "suit",
  "record",
  "bolt",
  "tire",
  "arm",
  "wrench",
  "ratchet",
  "hammer",
] as const;
export const DEBRIS_NAMES: Record<(typeof DEBRIS_KINDS)[number], string> = {
  antenna: "アンテナ",
  battery: "蓄電池",
  pod: "脱出ポッド",
  supply: "補給船",
  solar: "ソーラーパネル",
  xenon: "キセノンジェットエンジン",
  suit: "宇宙服",
  record: "ゴールデンレコード",
  bolt: "ボルト",
  tire: "タイヤ",
  arm: "ロボットアーム",
  wrench: "レンチ",
  ratchet: "ラチェット",
  hammer: "ハンマー",
};

export const collectionSchema = z.object({
  total: z.number(),
  found: z.array(z.object({ debris: z.string(), found_at: z.string() })),
});
export type Collection = z.infer<typeof collectionSchema>;

/** resultに入る、デブリ以外のキーの表示名(小惑星はデブリと同じ「名前→回数」、shots系は命中率として別表示する) */
export const RESULT_ITEM_NAMES: Record<string, string> = { ...DEBRIS_NAMES, asteroid: "小惑星" };

const memberSchema = z.object({
  id: z.number(),
  reserv_id: z.number(),
  user_id: z.number().nullable().optional(),
  pod_id: z.number().nullable().optional(),
  score: z.number().nullable().optional(),
  result: z.record(z.string(), z.number()).nullable().optional(),
  user: userSchema.nullable().optional(),
});
export type Attendee = z.infer<typeof memberSchema>;

export const RESERVATION_STATUSES = [
  "accepted",
  "playing",
  "done",
  "canceled",
  "error",
] as const;
export const RESERVATION_STATUS_LABELS: Record<
  (typeof RESERVATION_STATUSES)[number],
  string
> = {
  accepted: "受付済み",
  playing: "プレイ中",
  done: "完了",
  canceled: "キャンセル",
  error: "異常",
};

export const RESERVATION_TYPES = ["mistery", "shooting"] as const;
export const RESERVATION_TYPE_LABELS: Record<
  (typeof RESERVATION_TYPES)[number],
  string
> = {
  mistery: "ミステリー",
  shooting: "シューティング",
};

/** 予約メンバーの呼び方。shootingは「クルー」、misteryは「メンバー」。 */
export const RESERVATION_MEMBER_LABEL: Record<
  (typeof RESERVATION_TYPES)[number],
  string
> = {
  mistery: "メンバー",
  shooting: "クルー",
};

/** 予約番号の接頭辞(MISSION#123 / CASE#123)。 */
export const RESERVATION_CODE_PREFIX: Record<
  (typeof RESERVATION_TYPES)[number],
  string
> = {
  mistery: "CASE",
  shooting: "MISSION",
};

/** 同じ時間枠に同時に入れられる予約数(mantle側のreservationCapacityと同じ)。 */
export const RESERVATION_CAPACITY: Record<
  (typeof RESERVATION_TYPES)[number],
  number
> = {
  mistery: 6,
  shooting: 1,
};

/**
 * ミステリーのcheckpoint_idの状況ラベル(インデックス=値、geofront側のcheckpointOfと同じ対応)。
 * 0が未着手で、あとは答えを正解するたびに1つずつ増える。
 */
export const MISTERY_CHECKPOINT_LABELS = [
  "未着手",
  "地図の謎(部屋 0/3)",
  "地図の謎(部屋 1/3)",
  "地図の謎(部屋 2/3)",
  "謎③ 宇宙人のメモ",
  "謎④ 隕石の傷",
  "謎⑤ 帰り道",
  "真相・貸出申請書",
  "申請承認",
  // 9はシューティングの予約で分岐していたころの段階。今のgeofrontは通らない(古い記録の表示用)
  "シューティング前(旧)",
  "書き置き(HI)",
  "クリア",
] as const;

/** アトラクションごとのスケジュール表1枠の幅(分)(mantle側のreservationSlotMinutesと同じ)。
 * シューティングは短時間入れ替え制で15分、ミステリーは1チーム1時間貸し切りなので60分。 */
export const RESERVATION_SLOT_MINUTES: Record<
  (typeof RESERVATION_TYPES)[number],
  number
> = {
  mistery: 60,
  shooting: 15,
};

/**
 * ミステリーのチームで共有する進行状態(geofrontが報告する)。cleared_at/started_atは
 * エポックミリ秒。hints_usedはチームで一度でも開いたヒントのキーで、件数がヒント回数。
 */
const misteryProgressSchema = z.object({
  stage: z.number(),
  found: z.array(z.string()).nullable().optional(),
  approved: z.boolean().optional(),
  cleared_at: z.number().nullable().optional(),
  started_at: z.number().nullable().optional(),
  hints_used: z.array(z.string()).nullable().optional(),
});

export const reservationSchema = z.object({
  id: z.number(),
  visit_at: z.string(),
  created_at: z.string(),
  // done_at: statusがdoneになった実際の時刻(予定時刻のvisit_atとは別物)。
  done_at: z.string().nullable().optional(),
  // playing_at: statusが初めてplayingになった時刻(謎解き管理の経過時間の起点の予備)。
  playing_at: z.string().nullable().optional(),
  issuer: z.string(),
  status: z.enum(RESERVATION_STATUSES),
  type: z.enum(RESERVATION_TYPES),
  // mistery型予約のみ値を持つ(物理テーブル番号・進行チェックポイント)
  table_id: z.number().nullable().optional(),
  checkpoint_id: z.number().nullable().optional(),
  progress: misteryProgressSchema.nullable().optional(),
  members: z.array(memberSchema).optional(),
  // 一覧(GET /api/reservations)のみ返る人数。詳細はmembersの件数で分かる
  member_count: z.number().optional(),
});
export type Reservation = z.infer<typeof reservationSchema>;

export const reservationsListSchema = z.array(reservationSchema);

/**
 * アトラクション(type)単位の運営設定。continuous_operationは時間枠を使わず随時受け付ける
 * 運行形態かどうかで、trueの間は会場モニターの「次の空き」が「随時運行」になる。
 */
const attractionSettingSchema = z.object({
  type: z.enum(RESERVATION_TYPES),
  continuous_operation: z.boolean(),
});
export type AttractionSetting = z.infer<typeof attractionSettingSchema>;

export const attractionSettingsListSchema = z.array(attractionSettingSchema);
