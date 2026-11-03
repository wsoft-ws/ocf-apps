import { useEffect, useSyncExternalStore } from "react";

import { advanceReservation, fetchReservation, type MisteryProgress as RemoteMisteryProgress } from "./current-user";
import { trackEvent } from "../otel";
import {
  CHAT,
  CHAT6,
  CHAT7,
  CHAT7_PODS,
  CHAT8,
  HINTS,
  LOAN_ANSWER,
  LOAN_DEFAULT_TIME,
  MORNING_NOTE,
  NIGHT_ROOMS,
  QUESTIONS,
  S508_LINE,
  type Day,
  type Floor,
  type Line,
  type LoanField,
  type NightRoom,
  type Person,
  type RecordKey,
  type SceneKind,
} from "../data/mistery";

/**
 * 謎解きの進行。この端末(localStorage)に保存し、リロードしても続きから遊べる。
 * stageは物語の段階:
 * 0〜4 回答ドックの謎(①保管場所 ②地図 ③メモ ④傷 ⑤方角)、5 真相と最終問題(貸出申請書)、
 * 7 翌朝の書き置き(HIを読む)、8 業務完了。
 * 6(承認・シューティング前)はシューティングの予約で分岐していたころの段階で、今は通らない
 * (申請書を出すと、予約の有無にかかわらずPod隊が道を空けて段階7へ進む)。
 */
export type Progress = {
  startedAt: number | null;
  stage: number;
  /** 段階1で入れた部屋(入れた順)。月曜にS508を入れたときもここに残す(坂井が返す) */
  found: Found[];
  /** 段階1でいま答えている曜日の回答枠 */
  day: Day;
  /** 段階ごとに入れた答え(段階1はfoundに入る) */
  answers: string[];
  /** 記録が開いた時刻 */
  recordTimes: Partial<Record<RecordKey, number>>;
  /** 一度でも開いた記録(開いていないものにNEWを付ける) */
  opened: RecordKey[];
  /** チャットの「ここから新着」の位置(chatLogの添字)。-1でなし */
  unreadAt: number;
  /** 開いているヒント。キーは「段階-番号-1/2」 */
  hintsShown: Record<string, boolean>;
  /** 一度でも開いたヒント(クリア時の回数) */
  hintsUsed: Record<string, true>;
  /** 書きかけの在庫貸出申請書。受け渡し日時は0:00からの分 */
  loan: { time: number; room: string; item: string | null; kind: string | null };
  /** 申請してまちがっていた欄。nullはまだ申請していないか、書き直し中 */
  loanErrors: LoanField[] | null;
  approved: boolean;
  clearedAt: number | null;
  floor: Floor;
  /** いまの段階になった時刻(問題ごとの所要時間の計測用)。nullなら作業開始(startedAt)から */
  stageStartedAt: number | null;
  /** 問題ごとのまちがえた回数(計測用、この端末で入れた分)。キーはquestionIdOf */
  wrongCounts: Record<string, number>;
};

type Found = NightRoom | "S508";

export type ChatEntry =
  | { kind: "intro" }
  | { kind: "message"; person: Person; text: string }
  | { kind: "mine"; text: string }
  | { kind: "record"; record: RecordKey }
  | { kind: "truth" }
  | { kind: "notice"; tag: string; text: string; alarm: boolean }
  | { kind: "scene"; scene: SceneKind; text: string }
  /** 在庫貸出申請書をひらくボタン(段階5の間だけ最後に出る) */
  | { kind: "form" }
  /** 書き置きの写真 */
  | { kind: "post" }
  | { kind: "done" };

const STORAGE_KEY = "ocf.mistery-progress.v2";
/** 進捗の報告先(自分のチームの予約ID)。端末をまたいでも報告できるよう保存する */
const RESERV_KEY = "ocf.mistery-reserv-id";
/** チームのテーブル番号(mccで運営が割り当てる予約のtable_id)。計測の属性に使う */
const TABLE_KEY = "ocf.mistery-table-id";

const DEFAULTS: Progress = {
  startedAt: null,
  stage: 0,
  found: [],
  day: "mon",
  answers: [],
  recordTimes: {},
  opened: [],
  unreadAt: -1,
  hintsShown: {},
  hintsUsed: {},
  loan: { time: LOAN_DEFAULT_TIME, room: "", item: null, kind: null },
  loanErrors: null,
  approved: false,
  clearedAt: null,
  floor: "3F",
  stageStartedAt: null,
  wrongCounts: {},
};

/** 今は通らない段階6(シューティング前)にいる保存データは、翌朝(段階7)へ進める */
const skipShootingStage = (stage: number) => (stage === 6 ? 7 : stage);

const listeners = new Set<() => void>();
let current: Progress | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function load(): Progress {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (saved && typeof saved === "object") {
      const p: Progress = { ...DEFAULTS, ...saved };
      return { ...p, stage: skipShootingStage(p.stage) };
    }
  } catch {
    // 読めなければ最初から
  }
  return DEFAULTS;
}

function read(): Progress {
  current ??= load();
  return current;
}

function update(patch: Partial<Progress> | ((p: Progress) => Partial<Progress>)) {
  const p = read();
  const next: Progress = { ...p, ...(typeof patch === "function" ? patch(p) : patch) };
  // 段階が変わったら(自分の正解でも、他端末の同期でも、スタッフのジャンプでも)
  // そこから次の問題の所要時間を測る
  if (next.stage !== p.stage && next.stageStartedAt === p.stageStartedAt) next.stageStartedAt = Date.now();
  current = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // 保存できなくても、このタブの中では続けられる
  }
  for (const listener of listeners) listener();
  reportProgress(current);
}

const ROOM_OF_DAY = Object.fromEntries(NIGHT_ROOMS.map((n) => [n.day, n.room])) as Record<Day, NightRoom>;
const DAY_OF_ROOM = Object.fromEntries(NIGHT_ROOMS.map((n) => [n.room, n.day])) as Record<NightRoom, Day>;
const isNightRoom = (a: string): a is NightRoom => a in DAY_OF_ROOM;
const isFound = (a: string): a is Found => a === "S508" || isNightRoom(a);

/** 段階1で見つけた夜の部屋(S508は含めない) */
const foundRooms = (p: Progress): NightRoom[] => p.found.filter(isNightRoom);

// --- 進捗の報告(運営がmccで把握できるよう、予約へ段階とstatusを送る) ---

/**
 * 進行を1本の整数チェックポイント(0〜11)にまとめる。何も解いていなければ0で、
 * 正解したり物語が進んだりするたびに増える(常に前に進むだけの値)。
 * mccのMISTERY_CHECKPOINT_LABELSと同じ対応。
 */
function checkpointOf(p: Progress): number {
  if (!isStarted(p) || p.stage === 0) return 0;
  if (p.stage === 1) return 1 + foundRooms(p).length; // 段階0を解いて1、見つけた部屋ごとに+1(1〜3)
  if (p.stage < 5) return p.stage + 2; // 段階2〜4 → 4〜6
  if (p.stage === 5) return p.approved ? 8 : 7; // 真相・申請書 → 承認
  return p.stage + 3; // 7 書き置き → 10、8 クリア → 11(9は今は通らない段階6のぶん)
}

let reservId: number | null = null;
let lastSentKey = "";

/** 自分のチームの予約ID。モジュール変数に無ければlocalStorageから復元する */
function resolveReservId(): number | null {
  if (reservId !== null) return reservId;
  try {
    const saved = localStorage.getItem(RESERV_KEY);
    if (saved) reservId = Number(saved);
  } catch {
    // 読めなければ報告・同期のどちらも諦める
  }
  return reservId;
}

let tableId: number | null = null;

/** チームのテーブル番号。モジュール変数に無ければlocalStorageから復元する */
function resolveTableId(): number | null {
  if (tableId !== null) return tableId;
  try {
    const saved = localStorage.getItem(TABLE_KEY);
    if (saved) tableId = Number(saved);
  } catch {
    // 読めなければ計測の属性に付けないだけ
  }
  return tableId;
}

/** 予約から分かったテーブル番号を覚える(運営があとから割り当て・変更することがある) */
function rememberTable(id: number | null | undefined) {
  if (id === undefined || id === null || id === tableId) return;
  tableId = id;
  try {
    localStorage.setItem(TABLE_KEY, String(id));
  } catch {
    // 保存できなくても、このタブの中では使える
  }
}

/** 自分のチームの予約IDを覚える。覚えたら今の進捗をすぐ一度報告する */
export function attachReservation(id: number, table?: number | null) {
  rememberTable(table);
  if (reservId === id) return;
  reservId = id;
  // 別のチームに入り直したら、前のチームのテーブル番号は使わない
  if (table === undefined || table === null) {
    tableId = null;
    try {
      localStorage.removeItem(TABLE_KEY);
    } catch {
      // 消せなくても、次の同期で正しい番号に置き換わる
    }
  }
  try {
    localStorage.setItem(RESERV_KEY, String(id));
  } catch {
    // 保存できなくても、このタブの中では報告できる
  }
  lastSentKey = "";
  reportProgress(read());
}

/**
 * advanceReservationへ送るペイロード。チームで共有する進行状態だけを持つ(hintsShown等の端末ローカルなUI状態は含めない)。
 * hintsUsedは運営がmccでヒント回数を見られるよう、一度でも開いたヒントのキーを送る(mantleが端末間で和集合をとる)。
 */
function buildReportPayload(p: Progress) {
  return {
    status: (isCleared(p) ? "done" : "playing") as "playing" | "done",
    checkpoint_id: checkpointOf(p),
    progress: {
      stage: p.stage,
      found: p.found,
      approved: p.approved,
      cleared_at: p.clearedAt,
      started_at: p.startedAt,
      hints_used: Object.keys(p.hintsUsed),
    },
  };
}

/** 進行が前回の報告から変わっていれば、予約へ前進のみの報告を送る */
function reportProgress(p: Progress) {
  const id = resolveReservId();
  if (id === null || !isStarted(p)) return;
  const payload = buildReportPayload(p);
  // checkpoint_idだけで重複判定すると、foundのS508のように同じcheckpointの
  // まま変わるフィールドの報告が永遠にスキップされてしまうため、送信内容全体で見る。
  const key = JSON.stringify(payload);
  if (key === lastSentKey) return;
  lastSentKey = key;
  // 報告は進行の邪魔をしない。失敗しても次の変化でまた送られる
  void advanceReservation(id, payload).catch(() => {});
}

/**
 * スタッフ操作(リセット/巻き戻し)の結果を、advance_onlyの前進ガードを外して
 * サーバーへそのまま書く。前進のみの報告(reportProgress)だと、巻き戻した新しい
 * 値は「後退」としてサーバーに拒否されるか、そもそも未着手(isStarted=false)で
 * 送られもしないため、次のポーリングで他端末が報告していた古い(進んだ)progressが
 * この端末に戻ってきてしまい、リセット/巻き戻しが見た目には何も起きずに終わる。
 */
function reportStaffOverride(p: Progress) {
  const id = resolveReservId();
  if (id === null) return;
  const payload = buildReportPayload(p);
  lastSentKey = JSON.stringify(payload);
  void advanceReservation(id, payload, false).catch(() => {});
}

/**
 * ローカルの進行とチームの他端末の進行(ポーリングで取得したremote)を合わせる。
 * 単純に「進んでいる方で丸ごと上書き」はしない: 段階1では複数端末が別々の部屋を
 * 同時に見つけることがあり、checkpointが並んでいても発見済みの部屋の内容が違う
 * ことがあるため。foundは和集合、approvedはOR、stageは両者のstageとfoundの和集合
 * から再計算する(3部屋そろうと段階2)。
 * startedAt/clearedAtはタイムスタンプなのでmax/minせず、ローカルが無ければ採用する。
 */
function mergeSharedProgress(local: Progress, remote: RemoteMisteryProgress | null | undefined): Partial<Progress> | null {
  if (!remote) return null;
  // remote.foundはmantleに保存された生の文字列なので、未知の部屋名(手動編集等)が
  // 混ざっていても壊れないようisFoundで絞る。
  const found = Array.from(new Set([...local.found, ...(remote.found ?? []).filter(isFound)]));
  const nights = found.filter(isNightRoom).length;
  const stage = skipShootingStage(Math.max(local.stage, remote.stage ?? 0, nights >= NIGHT_ROOMS.length ? 2 : 0));
  const merged: Partial<Progress> = {
    startedAt: local.startedAt ?? remote.started_at ?? null,
    stage,
    found,
    approved: local.approved || !!remote.approved || stage >= 6,
    clearedAt: local.clearedAt ?? remote.cleared_at ?? null,
    // チームの他端末で開いたヒントも数える(クリア時の回数をチーム全体で揃える)
    hintsUsed: { ...local.hintsUsed, ...Object.fromEntries((remote.hints_used ?? []).map((k) => [k, true as const])) },
  };
  // 他の端末で段階1の回答枠が埋まったら、まだ空いている曜日へ回答枠を移す
  if (ROOM_OF_DAY[local.day] && found.includes(ROOM_OF_DAY[local.day])) merged.day = nextOpenDay(found, local.day);
  const changed = (Object.keys(merged) as (keyof typeof merged)[]).some(
    (k) => JSON.stringify(merged[k]) !== JSON.stringify(local[k]),
  );
  if (!changed) return null;
  // 他の端末が先に進めた物語も、この端末で「ここから新着」として読めるようにする
  if (merged.stage !== local.stage || merged.found?.length !== local.found.length) {
    const next = { ...local, ...merged };
    merged.unreadAt = settledLength(local);
    stampRecords(local, next, merged);
  }
  return merged;
}

const SYNC_INTERVAL_MS = 4000;

/**
 * チームの他端末の進行を定期的に取り込んで、誰かが進めたら自分の画面も進むようにする。
 * MisteryScreen(謎解きの全画面が経由する共通コンポーネント)で1回呼べば全画面に効く。
 */
export function useMisterySync() {
  useEffect(() => {
    let cancelled = false;
    async function tick() {
      const id = resolveReservId();
      if (id === null) return;
      try {
        const reservation = await fetchReservation(id);
        if (cancelled) return;
        rememberTable(reservation.table_id);
        const patch = mergeSharedProgress(read(), reservation.progress);
        if (patch) update(patch);
      } catch {
        // 次のtickでまた試す
      }
    }
    void tick();
    const timer = window.setInterval(tick, SYNC_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);
}

/** 進行状況。サーバー描画中と初回のハイドレーション中は最初の状態を返す */
export function useMisteryProgress(): Progress {
  return useSyncExternalStore(subscribe, read, () => DEFAULTS);
}

/** localStorageの進行を読めているか。読めるまではリダイレクトなどの判断をしない */
export function useProgressReady(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

export const isStarted = (p: Progress) => p.startedAt !== null;
const isCleared = (p: Progress) => p.clearedAt !== null;
/** 回答ドックを出す段階(謎①〜⑤と、書き置きのHI) */
export const hasDock = (p: Progress) => p.stage <= 4 || p.stage === 7;
/** シューティングへ行ける(申請書を出して謎解きをクリアした) */
export const canGoShooting = (p: Progress) => p.stage >= 7;

/** いまの段階の問い(段階1は選んでいる曜日の回答枠) */
export function questionOf(stage: number, day: Day) {
  if (stage === 1) return NIGHT_ROOMS.find((n) => n.day === day)?.question ?? "";
  return QUESTIONS[stage]?.text ?? "";
}

/** いまの段階にヒントがあるか */
export const hasHints = (stage: number) => (HINTS[stage]?.length ?? 0) > 0;

/** 全角→半角・小文字→大文字・空白やハイフンを除き、3桁の数字だけならSを付ける */
function normalizeAnswer(raw: string) {
  let s = raw.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  s = s
    .replace(/　/g, " ")
    .toUpperCase()
    .replace(/[\s_\-ー‐-―]/g, "");
  return /^\d{3}$/.test(s) ? `S${s}` : s;
}

/** まだ見つけていない曜日(fromの次から順に探す) */
function nextOpenDay(found: readonly string[], from: Day): Day {
  const order = NIGHT_ROOMS.map((n) => n.day);
  const start = order.indexOf(from);
  for (let i = 1; i <= order.length; i++) {
    const day = order[(start + i) % order.length];
    if (!found.includes(ROOM_OF_DAY[day])) return day;
  }
  return from;
}

/** いまの段階の正解(段階1は選んでいる曜日の部屋) */
function correctAnswer(p: Progress) {
  if (p.stage === 1) return ROOM_OF_DAY[p.day];
  return ({ 0: "S308", 2: "S101", 3: "BACK", 4: "14", 7: "HI" } as Record<number, string>)[p.stage] ?? "";
}

/**
 * チャットの最後に出る一時的なボタン(申請書)を除いた長さ。
 * 物語が進むと、新着はちょうどこの位置から始まる。
 */
function settledLength(p: Progress) {
  const log = chatLog(p);
  return log.length - log.filter((e) => e.kind === "form").length;
}

/** 新しく開いた記録に、開いた時刻を付ける */
function stampRecords(before: Progress, after: Progress, patch: Partial<Progress>) {
  const now = Date.now();
  const times = { ...before.recordTimes };
  const was = new Set(unlockedRecords(before));
  for (const r of unlockedRecords(after)) if (!was.has(r) && !times[r]) times[r] = now;
  patch.recordTimes = times;
}

/** 物語を進める。新しく届いた分に「ここから新着」を付け、開いた記録に時刻を付ける */
function advance(p: Progress, patch: Partial<Progress>, typed?: string) {
  const answers = [...p.answers];
  if (typed !== undefined && p.stage !== 1) answers[p.stage] = typed;
  const next = { ...p, ...patch, answers };
  const full: Partial<Progress> = { ...patch, answers, unreadAt: settledLength(p) };
  stampRecords(p, next, full);
  update(full);
}

export type AnswerResult = "correct" | "wrong" | "duplicate" | "empty" | "s508";

// --- 計測(OpenTelemetry) ---
// サーバー(mantle)には段階とstatusしか届かないため、回答の正誤・ヒント・申請書の
// まちがい・記録を開いた等、端末内でしか分からない出来事をここで送る。

/** どのチームの(予約番号・テーブル番号)・どの段階での出来事かを表す共通の属性 */
function progressAttrs(p: Progress) {
  return {
    "ocf.reservation.id": resolveReservId() ?? -1,
    // mantle側のメトリクス(ocf.mistery.table_assigned)と同じ属性名。未割り当ては-1
    "ocf.mistery.table_id": resolveTableId() ?? -1,
    "ocf.mistery.stage": p.stage,
    "ocf.mistery.checkpoint": checkpointOf(p),
  };
}

/** スタッフモードの操作中か。その間の回答・正解は、所要時間の集計から外せるよう印を付ける */
let byStaff = false;

function track(name: string, p: Progress, attrs: Record<string, string | number | boolean | string[]> = {}) {
  trackEvent(name, { ...progressAttrs(p), "ocf.mistery.by_staff": byStaff, ...attrs });
}

/** 謎解きをクリアした瞬間に、所要時間とヒントの回数を送る */
function trackClearIfNew(before: Progress) {
  const after = read();
  if (before.clearedAt !== null || after.clearedAt === null) return;
  track("mistery.cleared", after, {
    "ocf.mistery.clear.seconds": after.startedAt !== null ? Math.max(0, (after.clearedAt - after.startedAt) / 1000) : -1,
    "ocf.mistery.hints.used": Object.keys(after.hintsUsed).length,
  });
}

/**
 * Grafanaで「何問目か」を見るための問題ID。画面の番号(①〜⑤)に合わせる。
 * ②は曜日ごとに3つの回答枠があるので曜日を付ける。
 */
function questionIdOf(p: Progress): string {
  if (p.stage === 1) return `q2-${p.day}`;
  return ({ 0: "q1", 2: "q3", 3: "q4", 4: "q5", 5: "final", 7: "hi" } as Record<number, string>)[p.stage] ?? `stage${p.stage}`;
}

/** いまの問題が出てからの秒数(段階が変わった時刻、無ければ作業開始から) */
function questionSeconds(p: Progress): number {
  const from = p.stageStartedAt ?? p.startedAt;
  return from !== null ? Math.max(0, (Date.now() - from) / 1000) : -1;
}

/** まちがえた回数を1つ増やして、増やしたあとの回数を返す */
function countWrong(question: string): number {
  const count = (read().wrongCounts[question] ?? 0) + 1;
  update((p) => ({ wrongCounts: { ...p.wrongCounts, [question]: count } }));
  return count;
}

/** 問題ごとの、まちがえた回数・所要時間・何回目の回答かの属性 */
function questionAttrs(p: Progress, question: string, wrongCount: number, wrong: boolean) {
  return {
    "ocf.mistery.question": question,
    // この回答が何回目か(この端末で、この問題に。正解・不正解のみ数える)
    "ocf.mistery.attempt": wrongCount + (wrong ? 0 : 1),
    "ocf.mistery.question.wrong_count": wrongCount,
    "ocf.mistery.question.seconds": questionSeconds(p),
  };
}

/** 回答ドックの答えを確かめて、正解なら物語を進める */
export function submitAnswer(raw: string): AnswerResult {
  const before = read();
  const question = questionIdOf(before);
  const result = checkAnswer(raw);
  const wrongCount = result === "wrong" ? countWrong(question) : (before.wrongCounts[question] ?? 0);
  track("mistery.answer", before, {
    "ocf.mistery.answer.result": result,
    // 入れた答え(正規化したもの)。よくある誤答を見るため。長すぎるものは切る
    "ocf.mistery.answer.text": normalizeAnswer(raw).slice(0, 32),
    ...questionAttrs(before, question, wrongCount, result === "wrong"),
    ...(before.stage === 1 ? { "ocf.mistery.day": before.day } : {}),
    // その段階で開いたヒントの数(ヒントのキーは「段階-番号-1/2」)
    "ocf.mistery.hints.used.stage": Object.keys(before.hintsUsed).filter((k) => k.startsWith(`${before.stage}-`)).length,
  });
  if (result === "correct") {
    track("mistery.question_solved", before, {
      ...questionAttrs(before, question, wrongCount, false),
      ...(before.stage === 1 ? { "ocf.mistery.day": before.day } : {}),
    });
  }
  if (result === "correct") {
    const after = read();
    if (after.stage !== before.stage) {
      track("mistery.stage_advanced", after, {
        "ocf.mistery.stage.from": before.stage,
        // 作業開始(持ち物チェック)からの経過
        "ocf.mistery.elapsed.seconds": before.startedAt !== null ? (Date.now() - before.startedAt) / 1000 : -1,
      });
    }
    trackClearIfNew(before);
  }
  return result;
}

function checkAnswer(raw: string): AnswerResult {
  const p = read();
  const a = normalizeAnswer(raw);
  if (!a) return "empty";
  if (!hasDock(p)) return "wrong";
  if (p.stage === 1) {
    const room = ROOM_OF_DAY[p.day];
    if (p.found.includes(room)) return "duplicate";
    // 月曜の糸を左右逆に張るとS508。不正解ではなく坂井が「右から張ってあった」と返す
    if (a === "S508" && p.day === "mon" && !p.found.includes("S508")) {
      advance(p, { found: [...p.found, "S508"] });
      return "s508";
    }
    if (a !== room) return "wrong";
    const found: Found[] = [...p.found, room];
    const done = found.filter(isNightRoom).length === NIGHT_ROOMS.length;
    advance(p, { found, stage: done ? 2 : 1, day: done ? p.day : nextOpenDay(found, p.day) });
    return "correct";
  }
  if (a !== correctAnswer(p)) return "wrong";
  if (p.stage === 7) advance(p, { stage: 8, clearedAt: Date.now() }, a);
  else advance(p, { stage: p.stage + 1 }, a);
  return "correct";
}

/** 段階1で答える曜日を選ぶ */
export function chooseDay(day: Day) {
  update({ day });
}

/** 持ち物チェックのあと、チャットを開く */
export function startWork() {
  const before = read();
  update((p) => ({ startedAt: p.startedAt ?? Date.now(), unreadAt: p.stage === 0 ? 1 : -1 }));
  if (before.startedAt === null) track("mistery.work_started", read());
}

export function markOpened(record: RecordKey) {
  const before = read();
  update((p) => (p.opened.includes(record) ? {} : { opened: [...p.opened, record] }));
  if (!before.opened.includes(record)) {
    const unlockedAt = before.recordTimes[record];
    track("mistery.record_opened", before, {
      "ocf.mistery.record": record,
      // 記録が届いてから開くまで(届いた時刻が無ければ-1)
      "ocf.mistery.record.delay.seconds": unlockedAt ? (Date.now() - unlockedAt) / 1000 : -1,
    });
  }
}

export function toggleHint(key: string) {
  const before = read();
  if (!before.hintsShown[key]) {
    track("mistery.hint_shown", before, { "ocf.mistery.hint": key, "ocf.mistery.hint.first_time": !before.hintsUsed[key] });
  }
  update((p) => {
    const shown = !p.hintsShown[key];
    return {
      hintsShown: { ...p.hintsShown, [key]: shown },
      hintsUsed: shown ? { ...p.hintsUsed, [key]: true } : p.hintsUsed,
    };
  });
}

export function setFloor(floor: Floor) {
  const before = read();
  update({ floor });
  if (before.floor !== floor) track("mistery.floor_changed", before, { "ocf.mistery.floor": floor });
}

// --- 最終問題：在庫貸出申請書 ---

/** 申請書の欄を書き換える。承認後は書き換えられない */
export function editLoan(patch: Partial<Progress["loan"]>) {
  update((p) => (p.approved ? {} : { loan: { ...p.loan, ...patch }, loanErrors: null }));
}

/** 申請書の答え合わせ。まちがっている欄を返す */
function loanErrorsOf(loan: Progress["loan"]): LoanField[] {
  const errors: LoanField[] = [];
  if (loan.time !== LOAN_ANSWER.time) errors.push("time");
  if (normalizeAnswer(loan.room) !== LOAN_ANSWER.room) errors.push("room");
  if (loan.item !== LOAN_ANSWER.item) errors.push("item");
  if (loan.kind !== LOAN_ANSWER.kind) errors.push("kind");
  return errors;
}

/** 申請する。4つの欄がすべて正しければ承認される */
export function submitLoan() {
  const before = read();
  update((p) => {
    if (p.approved) return {};
    const errors = loanErrorsOf(p.loan);
    return errors.length ? { loanErrors: errors } : { loanErrors: [], approved: true };
  });
  if (!before.approved) {
    const errors = read().loanErrors ?? [];
    const question = questionIdOf(before);
    const wrongCount = errors.length ? countWrong(question) : (before.wrongCounts[question] ?? 0);
    const attrs = questionAttrs(before, question, wrongCount, errors.length > 0);
    track("mistery.loan_submitted", before, {
      "ocf.mistery.loan.approved": errors.length === 0,
      "ocf.mistery.loan.errors": errors,
      "ocf.mistery.loan.error_count": errors.length,
      ...attrs,
    });
    if (!errors.length) track("mistery.question_solved", before, attrs);
  }
}

/**
 * 承認された申請書を出して、チャット⑦へ進む。
 * シューティングの予約の有無にかかわらず、Pod隊が道を空けてそのまま翌朝(段階7)へ。
 */
export function finishLoan() {
  const p = read();
  if (!p.approved || p.stage !== 5) return;
  advance(p, { stage: 7 });
  track("mistery.stage_advanced", read(), {
    "ocf.mistery.stage.from": p.stage,
    "ocf.mistery.elapsed.seconds": p.startedAt !== null ? (Date.now() - p.startedAt) / 1000 : -1,
  });
}

// --- スタッフモード ---

/** スタッフモードの「正解を入力」 */
export function enterCorrectAnswer() {
  byStaff = true;
  try {
    enterCorrectAnswerAsStaff();
  } finally {
    byStaff = false;
  }
}

function enterCorrectAnswerAsStaff() {
  const p = read();
  track("mistery.staff.correct_answer", p);
  if (!isStarted(p)) return startWork();
  if (hasDock(p)) {
    checkAnswer(correctAnswer(p));
    return trackClearIfNew(p);
  }
  if (p.stage === 5) {
    if (!p.approved) {
      update({ loan: { time: LOAN_ANSWER.time, room: LOAN_ANSWER.room, item: LOAN_ANSWER.item, kind: LOAN_ANSWER.kind } });
      submitLoan();
    }
    finishLoan();
  }
}

/** スタッフモードの段階ジャンプ */
export function jumpToStage(stage: number) {
  track("mistery.staff.jump", read(), { "ocf.mistery.stage.to": stage });
  const answers = ["S308", "", "S101", "BACK", "14", "", "", "HI"].slice(0, stage);
  update((p) => {
    const to = skipShootingStage(stage);
    const next: Progress = {
      ...p,
      startedAt: p.startedAt ?? Date.now(),
      stage: to,
      found: to >= 2 ? NIGHT_ROOMS.map((n) => n.room) : [],
      day: "mon",
      answers,
      unreadAt: -1,
      loan: to >= 6 ? { ...LOAN_ANSWER } : DEFAULTS.loan,
      loanErrors: null,
      approved: to >= 6,
      clearedAt: to >= 8 ? Date.now() : null,
    };
    return next;
  });
  // 後退ジャンプだと前進のみの通常報告では巻き戻せないため、ここだけ無条件に書く
  reportStaffOverride(read());
}

export function resetProgress() {
  track("mistery.staff.reset", read());
  update(DEFAULTS);
  reportStaffOverride(read());
}

/** 開いている記録(古い順) */
export function unlockedRecords(p: Progress): RecordKey[] {
  const records: RecordKey[] = [];
  if (p.stage >= 1) records.push("box");
  for (const room of foundRooms(p)) records.push(DAY_OF_ROOM[room]);
  if (p.stage >= 3) records.push("s101");
  if (p.stage >= 7) records.push("post");
  return records;
}

/** 記録一覧の時刻(開いた時刻。スタッフのジャンプで開いたものは仮の時刻) */
export function recordTime(p: Progress, record: RecordKey, index: number) {
  const t = p.recordTimes[record];
  if (!t) {
    const m = 14 * 60 + 36 + index * 7;
    return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
  }
  const d = new Date(t);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** クリア時の「◯分・ヒント◯回」 */
export function clearStats(p: Progress) {
  const mins =
    p.startedAt !== null && p.clearedAt !== null ? Math.max(1, Math.round((p.clearedAt - p.startedAt) / 60000)) : null;
  return `${mins ? `${mins}分・` : ""}ヒント${Object.keys(p.hintsUsed).length}回`;
}

/** いまの段階までに届いたチャット */
export function chatLog(p: Progress): ChatEntry[] {
  const log: ChatEntry[] = [{ kind: "intro" }];
  const line = (l: Line) => {
    if (l[0] === "sys") log.push({ kind: "notice", tag: l[2]?.alarm ? "警報" : "システム", text: l[1], alarm: !!l[2]?.alarm });
    else if (l[0] === "scene") log.push({ kind: "scene", scene: l[1], text: l[2] });
    else log.push({ kind: "message", person: l[0], text: l[1] });
  };
  const mine = (text: string) => log.push({ kind: "mine", text });
  const record = (r: RecordKey) => log.push({ kind: "record", record: r });

  for (let i = 0; i < CHAT.length && i <= Math.min(p.stage, 4); i++) {
    CHAT[i].forEach(line);
    if (i === 0 && p.stage > 0) {
      mine(p.answers[0] || "S308");
      record("box");
    }
    if (i === 1)
      for (const room of p.found) {
        mine(room);
        if (room === "S508") line(S508_LINE);
        else record(DAY_OF_ROOM[room]);
      }
    if (i === 2 && p.stage > 2) {
      mine(p.answers[2] || "S101");
      record("s101");
    }
    if (i === 3 && p.stage > 3) mine(p.answers[3] || "BACK");
    if (i === 4 && p.stage > 4) mine(p.answers[4] || "14");
  }
  if (p.stage >= 5) {
    log.push({ kind: "truth" });
    CHAT6.forEach(line);
    if (p.stage === 5) log.push({ kind: "form" });
  }
  if (p.stage >= 6) {
    mine("在庫貸出申請書を提出");
    CHAT7.forEach(line);
    CHAT7_PODS.forEach(line);
  }
  if (p.stage >= 7) {
    log.push({ kind: "notice", tag: "翌朝", text: MORNING_NOTE, alarm: false });
    log.push({ kind: "post" });
    record("post");
  }
  if (p.stage >= 8) {
    mine(p.answers[7] || "HI");
    CHAT8.forEach(line);
    log.push({ kind: "done" });
  }
  return log;
}

const STAGE_NAMES = [
  "① 遺留品の保管場所",
  "② 地図の謎",
  "③ 宇宙人のメモ",
  "④ 隕石の傷",
  "⑤ 帰り道",
  "最終問題（申請書）",
  "承認済み・シューティング前",
  "書き置き（HI）",
  "クリア",
];

/** スタッフモードに出す「いまの状態」 */
export function stateLabel(p: Progress) {
  if (!isStarted(p)) return "勤務予定";
  const name = STAGE_NAMES[p.stage] ?? `段階 ${p.stage}`;
  if (p.stage === 1) return `${name}（${foundRooms(p).length}/3）`;
  if (p.stage === 5 && p.approved) return `${name}・承認済み`;
  return name;
}
