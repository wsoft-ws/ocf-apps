import { useEffect, useSyncExternalStore } from "react";

import { advanceReservation, fetchReservation, type MisteryProgress as RemoteMisteryProgress } from "./current-user";
import {
  CHAT,
  CHAT_AFTER_TRUTH,
  CLEARED_LINE,
  NIGHT_ROOMS,
  type Floor,
  type NightRoom,
  type Person,
  type RecordKey,
} from "../data/mistery";

/**
 * 謎解きの進行。この端末(localStorage)に保存し、リロードしても続きから遊べる。
 * stageは回答ドックの段階(0〜4)で、14を入れると5(真相とエンディング)になる。
 */
export type Progress = {
  startedAt: number | null;
  stage: number;
  /** 段階1で見つけた部屋(入れた順) */
  found: NightRoom[];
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
  /** 検疫室へ向かい、遺留品に書き置きが加わったか */
  noteAdded: boolean;
  /** エンディングの何ステップ目か(0〜5) */
  endingStep: number;
  decoded: boolean;
  approved: boolean;
  clearedAt: number | null;
  floor: Floor;
};

export type ChatEntry =
  | { kind: "intro" }
  | { kind: "message"; person: Person; text: string }
  | { kind: "mine"; text: string }
  | { kind: "record"; record: RecordKey }
  | { kind: "truth" }
  | { kind: "go" };

const STORAGE_KEY = "ocf.mistery-progress";
/** 進捗の報告先(自分のチームの予約ID)。端末をまたいでも報告できるよう保存する */
const RESERV_KEY = "ocf.mistery-reserv-id";

const DEFAULTS: Progress = {
  startedAt: null,
  stage: 0,
  found: [],
  answers: [],
  recordTimes: {},
  opened: [],
  unreadAt: -1,
  hintsShown: {},
  hintsUsed: {},
  noteAdded: false,
  endingStep: 0,
  decoded: false,
  approved: false,
  clearedAt: null,
  floor: "3F",
};

const listeners = new Set<() => void>();
let current: Progress | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function load(): Progress {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (saved && typeof saved === "object") return { ...DEFAULTS, ...saved };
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
  current = { ...p, ...(typeof patch === "function" ? patch(p) : patch) };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // 保存できなくても、このタブの中では続けられる
  }
  for (const listener of listeners) listener();
  reportProgress(current);
}

// --- 進捗の報告(運営がmccで把握できるよう、予約へ段階とstatusを送る) ---

/**
 * 進行を1本の整数チェックポイント(0〜13)にまとめる。何も解いていなければ0で、
 * 答えを正解するたびに1つずつ増える(常に前に進むだけの値)。
 * 段階1は夜回りで3部屋を見つける間、見つけた数だけ別々に増える(他の段階は
 * 1問につき1回答なので、answers.length相当はstage自体が表す)。
 */
function checkpointOf(p: Progress): number {
  if (!isStarted(p)) return 0;
  if (p.stage === 0) return 0; // まだ最初の答えを解いていない
  if (p.stage === 1) return 1 + p.found.length; // 段階0を解いて1、見つけた部屋ごとに+1(1〜3)
  if (p.stage < 5) return p.stage + 2; // 段階2〜4 → 4〜6(段階0の1問+部屋3問の続き)
  if (!p.noteAdded) return 7; // 真相に到達(エンディング前)
  return 8 + p.endingStep; // 検疫室の6ステップ → 8〜13(13でクリア)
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

/** 自分のチームの予約IDを覚える。覚えたら今の進捗をすぐ一度報告する */
export function attachReservation(id: number) {
  if (reservId === id) return;
  reservId = id;
  try {
    localStorage.setItem(RESERV_KEY, String(id));
  } catch {
    // 保存できなくても、このタブの中では報告できる
  }
  lastSentKey = "";
  reportProgress(read());
}

/** advanceReservationへ送るペイロード。チームで共有する進行状態だけを持つ(hintsShown等の端末ローカルなUI状態は含めない) */
function buildReportPayload(p: Progress) {
  return {
    status: (isCleared(p) ? "done" : "playing") as "playing" | "done",
    checkpoint_id: checkpointOf(p),
    progress: {
      stage: p.stage,
      found: p.found,
      note_added: p.noteAdded,
      ending_step: p.endingStep,
      decoded: p.decoded,
      approved: p.approved,
      cleared_at: p.clearedAt,
      started_at: p.startedAt,
    },
  };
}

/** 進行が前回の報告から変わっていれば、予約へ前進のみの報告を送る */
function reportProgress(p: Progress) {
  const id = resolveReservId();
  if (id === null || !isStarted(p)) return;
  const payload = buildReportPayload(p);
  // checkpoint_idだけで重複判定すると、decoded/approvedのように同じcheckpointの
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
 * ことがあるため。foundは和集合、真偽値はOR、ending_stepはmaxで合成し、stageは
 * 両者のstageとfoundの和集合から再計算する(submitAnswerの閾値と同じ3部屋)。
 * startedAt/clearedAtはタイムスタンプなのでmax/minせず、ローカルが無ければ採用する。
 */
function mergeSharedProgress(local: Progress, remote: RemoteMisteryProgress | null | undefined): Partial<Progress> | null {
  if (!remote) return null;
  // remote.foundはmantleに保存された生の文字列なので、未知の部屋名(手動編集等)が
  // 混ざっていてもROOM_RECORD[room]参照で壊れないようisNightRoomで絞る。
  const found = Array.from(new Set([...local.found, ...remote.found.filter(isNightRoom)]));
  const merged: Partial<Progress> = {
    startedAt: local.startedAt ?? remote.started_at,
    stage: Math.max(local.stage, remote.stage, found.length >= NIGHT_ROOMS.length ? 2 : 0),
    found,
    noteAdded: local.noteAdded || remote.note_added,
    endingStep: Math.max(local.endingStep, remote.ending_step),
    decoded: local.decoded || remote.decoded,
    approved: local.approved || remote.approved,
    clearedAt: local.clearedAt ?? remote.cleared_at,
  };
  const changed = (Object.keys(merged) as (keyof typeof merged)[]).some(
    (k) => JSON.stringify(merged[k]) !== JSON.stringify(local[k]),
  );
  return changed ? merged : null;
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
export const isSolved = (p: Progress) => p.stage >= 5;
export const isCleared = (p: Progress) => p.clearedAt !== null;

/** 全角→半角・小文字→大文字・空白やハイフンを除き、3桁の数字だけならSを付ける */
function normalizeAnswer(raw: string) {
  let s = raw.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  s = s
    .replace(/　/g, " ")
    .toUpperCase()
    .replace(/[\s_\-ー‐-―]/g, "");
  return /^\d{3}$/.test(s) ? `S${s}` : s;
}

const ROOM_RECORD = Object.fromEntries(NIGHT_ROOMS.map((n) => [n.room, n.record])) as Record<NightRoom, RecordKey>;
const isNightRoom = (a: string): a is NightRoom => a in ROOM_RECORD;

/** いまの段階の正解(段階1はまだ見つけていない部屋のひとつ) */
function correctAnswer(p: Progress) {
  if (p.stage === 1) return NIGHT_ROOMS.find((n) => !p.found.includes(n.room))?.room ?? "S301";
  return ["S308", "", "S101", "BACK", "14"][Math.min(p.stage, 4)];
}

function advance(p: Progress, patch: Partial<Progress>, typed: string) {
  const answers = [...p.answers];
  if (p.stage !== 1) answers[p.stage] = typed;
  const now = Date.now();
  const recordTimes = { ...p.recordTimes };
  if (p.stage === 0) recordTimes.box = now;
  if (p.stage === 1 && isNightRoom(typed)) recordTimes[ROOM_RECORD[typed]] = now;
  if (p.stage === 2) recordTimes.s101 = now;
  update({ ...patch, answers, recordTimes, unreadAt: chatLog(p).length });
}

/** 回答ドックの答えを確かめて、正解なら次の段階へ進める */
export function submitAnswer(raw: string): "correct" | "wrong" | "duplicate" | "empty" {
  const p = read();
  const a = normalizeAnswer(raw);
  if (!a) return "empty";
  if (p.stage === 1 && isNightRoom(a)) {
    if (p.found.includes(a)) return "duplicate";
    const found = [...p.found, a];
    advance(p, { found, stage: found.length === NIGHT_ROOMS.length ? 2 : 1 }, a);
    return "correct";
  }
  if (p.stage !== 1 && p.stage < 5 && a === correctAnswer(p)) {
    advance(p, { stage: p.stage + 1 }, a);
    return "correct";
  }
  return "wrong";
}

/** 持ち物チェックのあと、チャットを開く */
export function startWork() {
  update((p) => ({ startedAt: p.startedAt ?? Date.now(), unreadAt: p.stage === 0 ? 1 : -1 }));
}

export function markOpened(record: RecordKey) {
  update((p) => (p.opened.includes(record) ? {} : { opened: [...p.opened, record] }));
}

export function toggleHint(key: string) {
  update((p) => {
    const shown = !p.hintsShown[key];
    return {
      hintsShown: { ...p.hintsShown, [key]: shown },
      hintsUsed: shown ? { ...p.hintsUsed, [key]: true } : p.hintsUsed,
    };
  });
}

export function setFloor(floor: Floor) {
  update({ floor });
}

/** 真相のあと「検疫室へ向かう」。書き置きの写真が遺留品に加わる */
export function addNote() {
  update({ noteAdded: true });
}

/** エンディングの下のボタン。解読・承認はその場で済ませてから次へ進む */
export function nextEndingStep() {
  update((p) => {
    if (p.endingStep === 1 && !p.decoded) return { decoded: true };
    if (p.endingStep === 3 && !p.approved) return { approved: true };
    return { endingStep: p.endingStep + 1 };
  });
}

/** 帰還方位を入れて発進準備。14ならクリア */
export function launch(raw: string) {
  if (normalizeAnswer(raw) !== "14") return false;
  update({ endingStep: 5, clearedAt: Date.now() });
  return true;
}

/** スタッフモードの「正解を入力」 */
export function enterCorrectAnswer() {
  const p = read();
  if (!isStarted(p)) return startWork();
  if (p.stage < 5) return void submitAnswer(correctAnswer(p));
  if (!p.noteAdded) return addNote();
  if (p.endingStep === 4) return void launch("14");
  if (p.endingStep < 4) nextEndingStep();
}

/** スタッフモードの段階ジャンプ。5はエンディングの最初 */
export function jumpToStage(stage: number) {
  const all = NIGHT_ROOMS.map((n) => n.room);
  const answers = ["S308", "", "S101", "BACK", "14"].slice(0, stage);
  update((p) => ({
    startedAt: p.startedAt ?? Date.now(),
    stage,
    found: stage >= 2 ? all : [],
    answers,
    unreadAt: -1,
    endingStep: 0,
    decoded: false,
    approved: false,
    clearedAt: null,
    noteAdded: stage >= 5,
  }));
  // 後退ジャンプだと前進のみの通常報告では巻き戻せないため、ここだけ無条件に書く
  reportStaffOverride(read());
}

export function resetProgress() {
  update(DEFAULTS);
  reportStaffOverride(read());
}

/** 開いている記録(古い順) */
export function unlockedRecords(p: Progress): RecordKey[] {
  const records: RecordKey[] = [];
  if (p.stage >= 1) records.push("box");
  for (const room of p.found) records.push(ROOM_RECORD[room]);
  if (p.stage >= 3) records.push("s101");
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
  const say = ([person, text]: [Person, string]) => log.push({ kind: "message", person, text });
  const mine = (text: string) => log.push({ kind: "mine", text });
  const record = (r: RecordKey) => log.push({ kind: "record", record: r });

  for (let i = 0; i < CHAT.length && i <= Math.min(p.stage, 4); i++) {
    CHAT[i].forEach(say);
    if (i === 0 && p.stage > 0) {
      mine(p.answers[0] || "S308");
      record("box");
    }
    if (i === 1)
      for (const room of p.found) {
        mine(room);
        record(ROOM_RECORD[room]);
      }
    if (i === 2 && p.stage > 2) {
      mine(p.answers[2] || "S101");
      record("s101");
    }
    if (i === 3 && p.stage > 3) mine(p.answers[3] || "BACK");
    if (i === 4 && p.stage > 4) mine(p.answers[4] || "14");
  }
  if (isSolved(p)) {
    log.push({ kind: "truth" });
    CHAT_AFTER_TRUTH.forEach(say);
    log.push({ kind: "go" });
    if (isCleared(p)) say(CLEARED_LINE);
  }
  return log;
}

/** スタッフモードに出す「いまの状態」 */
export function stateLabel(p: Progress) {
  if (!isStarted(p)) return "勤務予定";
  if (isSolved(p)) return isCleared(p) ? "クリア済み" : `エンディング ${p.endingStep + 1}/6`;
  return `段階 ${p.stage}${p.stage === 1 ? `（${p.found.length}/3）` : ""}`;
}
