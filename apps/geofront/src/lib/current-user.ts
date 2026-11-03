const STORAGE_KEY = "ocf.user";
const REGISTRATION_LOCK_NAME = "ocf.user.registration";
const REGISTRATION_LOCK_KEY = "ocf.user.registration-lock";
const REGISTRATION_LOCK_TTL_MS = 30_000;

export type CurrentUser = {
  id: number;
  name: string;
  ranked?: boolean;
  warhead?: number;
  icon?: number;
  friend_code?: string;
  high_score?: string;
};

const ADJECTIVES = ["しずかな", "げんきな", "すばやい", "ねむたい", "いさましい", "ひそやかな"];
const NOUNS = ["パイロット", "オペレーター", "たんけんか", "クルー", "きかんし", "レンジャー"];

function randomNickname(): string {
  const a = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const n = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  return `${a}${n}${Math.floor(Math.random() * 1000)}`;
}

function getStoredUser(): CurrentUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    // 旧スキーマ時代にlocalStorageへ保存された値には`nickname`しかなく、
    // `name`を素通しで使うとPod設定の名前欄が空(undefined)になってしまう。
    const stored = JSON.parse(raw) as CurrentUser & { nickname?: string };
    if (stored.name === undefined && typeof stored.nickname === "string") {
      stored.name = stored.nickname;
    }
    return stored;
  } catch {
    return null;
  }
}

function setStoredUser(user: CurrentUser) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  } catch {
    // ponytail: localStorageが使えない(プライベートモード等)場合は毎回登録し直すだけで諦める
  }
}

/** 成功した更新結果を現在のブラウザーのユーザーとして保存する。 */
export function rememberUser(user: CurrentUser) {
  setStoredUser(user);
}

function createLockOwner(): string {
  return typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

type RegistrationLock = { owner: string; expiresAt: number };

function getRegistrationLock(): RegistrationLock | null {
  try {
    const raw = localStorage.getItem(REGISTRATION_LOCK_KEY);
    if (!raw) return null;
    const lock = JSON.parse(raw) as RegistrationLock;
    return typeof lock.owner === "string" && typeof lock.expiresAt === "number" ? lock : null;
  } catch {
    return null;
  }
}

/** Web Locks APIが使えないブラウザー向けの、localStorageを使ったタブ間排他。 */
async function withStorageRegistrationLock(operation: () => Promise<CurrentUser>): Promise<CurrentUser> {
  const owner = createLockOwner();

  for (;;) {
    const lock = getRegistrationLock();
    if (!lock || lock.expiresAt <= Date.now()) {
      try {
        localStorage.setItem(
          REGISTRATION_LOCK_KEY,
          JSON.stringify({ owner, expiresAt: Date.now() + REGISTRATION_LOCK_TTL_MS }),
        );
        if (getRegistrationLock()?.owner === owner) break;
      } catch {
        // localStorageを使えない場合は、同一タブ内のinflight共有だけにフォールバックする。
        return operation();
      }
    }
    await wait(100);
  }

  try {
    // ロック取得待ちの間に別タブが登録を済ませていることがある。
    const stored = getStoredUser();
    return stored ?? (await operation());
  } finally {
    try {
      if (getRegistrationLock()?.owner === owner) localStorage.removeItem(REGISTRATION_LOCK_KEY);
    } catch {
      // localStorageの掃除に失敗しても、TTL経過後に別タブが引き継げる。
    }
  }
}

async function createUser(): Promise<CurrentUser> {
  const res = await fetch("/api/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: randomNickname() }),
  });
  if (!res.ok) throw new Error("failed to register user");
  const user = (await res.json()) as CurrentUser;
  setStoredUser(user);
  return user;
}

async function registerUser(): Promise<CurrentUser> {
  if ("locks" in navigator) {
    return navigator.locks.request(REGISTRATION_LOCK_NAME, async () => {
      const stored = getStoredUser();
      return stored ?? createUser();
    });
  }
  return withStorageRegistrationLock(createUser);
}

// 初回マウント時に複数のコンポーネントが同時にensureUser()を呼んでも、
// POST /api/usersが1回だけ飛ぶようにするための進行中リクエストの共有。
let inflight: Promise<CurrentUser> | null = null;

/** 初回アクセス時にmantleへユーザー登録し、以後はlocalStorageのIDを使い回す */
export async function ensureUser(): Promise<CurrentUser> {
  const stored = getStoredUser();
  if (stored) return stored;
  if (inflight) return inflight;

  inflight = registerUser();

  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}

/** 求人票のQR(/recruit?id=クルーID)でアクセスしたクルーに現在のユーザーを紐付ける */
export async function linkAttendee(attendeeId: number, userId: number): Promise<void> {
  const res = await fetch(`/api/attendees/${attendeeId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId }),
  });
  if (!res.ok) throw new Error("failed to link attendee");
}

export class ReservationNotFoundError extends Error {}
export class ReservationTypeMismatchError extends Error {}

/**
 * ミステリーは求人票のQRのような経路を持たないので、勤務予定を初めて開いたときに
 * 入力してもらった予約ID(受付で伝えられる番号)へ、現在のユーザーを紐付ける。
 * 受付が人数分の未割当クルー行を先に作っているので、addAttendeeへuser_idを渡すと
 * (新規に増やすのではなく)その空き行へ割り当ててもらえる。
 * すでに紐付け済みの再送信はconflict(409)になるが、結果としては紐付いているので
 * 成功として扱う。
 */
export async function joinMisteryReservation(reservationId: number, userId: number): Promise<void> {
  const resRes = await fetch(`/api/reservations/${reservationId}`);
  if (resRes.status === 404) throw new ReservationNotFoundError();
  if (!resRes.ok) throw new Error("failed to fetch reservation");
  const reservation = (await resRes.json()) as Reservation;
  if (reservation.type !== "mistery") throw new ReservationTypeMismatchError();

  const attendeeRes = await fetch(`/api/reservations/${reservationId}/attendees`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId }),
  });
  if (!attendeeRes.ok && attendeeRes.status !== 409) throw new Error("failed to join reservation");
}

/** mantle上の最新のユーザー情報(ハイスコア等)を取得する。localStorageのキャッシュは更新しない */
export async function fetchUser(id: number): Promise<CurrentUser> {
  const res = await fetch(`/api/users/${id}`);
  if (!res.ok) throw new Error("failed to fetch user");
  return (await res.json()) as CurrentUser;
}

export async function updateNickname(id: number, name: string): Promise<CurrentUser> {
  const res = await fetch(`/api/users/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error("failed to update nickname");
  return (await res.json()) as CurrentUser;
}

/**
 * ランキング掲載可否・特殊弾頭の種類(0~3)・Podアイコン(0~10)をmantleへ保存する。
 * 保存できたらlocalStorageのユーザーも更新する(古いままだと、次にPod設定を開いたとき
 * ensureUser()が返すキャッシュで選んだ値が巻き戻ってしまう)。
 */
export async function updatePodSettings(
  id: number,
  input: { ranked?: boolean; warhead?: number; icon?: number },
): Promise<void> {
  const res = await fetch(`/api/users/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("failed to update pod settings");
  setStoredUser((await res.json()) as CurrentUser);
}

export type RankingEntry = {
  rank: number;
  id: number;
  name: string;
  high_score: string;
  icon?: number;
  /** friendsでのみ付く。自分と同じチームのクルーならtrue */
  same_team?: boolean;
};
export type Ranking = {
  top: RankingEntry[];
  nearby: RankingEntry[];
  friends: RankingEntry[];
  /** 今日(JST)のベストスコアだけで集計した上位15人 */
  daily: RankingEntry[];
  total: number | null;
};

/** ランキング掲載ユーザーのハイスコア上位15人、自分の周囲15人、自分と知り合い全員、掲載人数をmantleから取得する */
export async function fetchRanking(id: number): Promise<Ranking> {
  const res = await fetch(`/api/users/${id}/ranking`);
  if (!res.ok) throw new Error("failed to fetch ranking");
  const r = (await res.json()) as Partial<Ranking>;
  // ロールアウト中はgeofrontとmantleのバージョンがずれることがあり、古いmantleの
  // レスポンスにはfriendsやtotal、dailyが含まれないため、欠けていれば空として扱う。
  return { top: r.top ?? [], nearby: r.nearby ?? [], friends: r.friends ?? [], daily: r.daily ?? [], total: r.total ?? null };
}

export class AcquaintanceNotFoundError extends Error {}
export class SelfAcquaintanceError extends Error {}

/** 相手の知り合いコードを指定して知り合いを追加する。見つからなければAcquaintanceNotFoundError、自分のコードならSelfAcquaintanceErrorを投げる */
export async function addAcquaintance(id: number, code: string): Promise<void> {
  const res = await fetch(`/api/users/${id}/friends`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  if (res.status === 404) throw new AcquaintanceNotFoundError("user not found");
  if (res.status === 400) throw new SelfAcquaintanceError("cannot add yourself");
  if (!res.ok) throw new Error("failed to add acquaintance");
}

/**
 * mistery予約でチームの複数端末間で共有する進行状態。geofront側のProgress
 * (mistery-progress.ts)のうち、同期が必要な項目だけを持つ(snake_caseはmantleの
 * JSONタグそのまま)。
 */
export type MisteryProgress = {
  stage: number;
  found: string[];
  approved: boolean;
  cleared_at: number | null;
  started_at: number | null;
  /** チームの誰かが一度でも開いたヒントのキー(mccの謎解き管理でヒント回数として出す) */
  hints_used?: string[] | null;
};

export type Reservation = {
  id: number;
  visit_at: string;
  created_at: string;
  status: string;
  type: string;
  /** 謎解きのテーブル番号(mccで運営が割り当てる)。未割り当てなら無い */
  table_id?: number | null;
  progress?: MisteryProgress | null;
  members?: { id: number }[];
};

/**
 * 自分がクルーとして入っている、指定したアトラクション(mistery/shooting)のチーム
 * (予約)。どのチームにも入っていなければnull。typeを指定しないと、両方のアトラクション
 * の予約に同時に入っている場合に呼び出し元が期待しない方が返ることがある。
 */
export async function fetchMyReservation(userId: number, type: "mistery" | "shooting"): Promise<Reservation | null> {
  const res = await fetch(`/api/users/${userId}/reservation?type=${type}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("failed to fetch reservation");
  return (await res.json()) as Reservation;
}

/** 予約を1件取得する。謎解きの進捗(progress)をチームの他端末からポーリングするために使う */
export async function fetchReservation(id: number): Promise<Reservation> {
  const res = await fetch(`/api/reservations/${id}`);
  if (!res.ok) throw new Error("failed to fetch reservation");
  return (await res.json()) as Reservation;
}

/**
 * 謎解きの進捗を予約に報告する。advanceOnly(既定true)付きなので、チーム内の
 * 複数端末がそれぞれ報告しても、遅れた端末が進行(status/checkpoint_id/progress)を
 * 巻き戻さない。運営はmccの予約(CASE)詳細でこの値を見られる。
 *
 * advanceOnly:falseは、スタッフモードのリセット/巻き戻し専用。通常は進行が後退
 * しないよう前進のみでガードされているため、staffが明示的に戻す操作だけは
 * このガードを外して送った値をそのまま書く必要がある(運営(mcc)の手動更新と同じ扱い)。
 */
export async function advanceReservation(
  id: number,
  input: { status?: "playing" | "done"; checkpoint_id?: number; progress?: MisteryProgress },
  advanceOnly = true,
): Promise<void> {
  const res = await fetch(`/api/reservations/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...input, advance_only: advanceOnly }),
  });
  if (!res.ok) throw new Error("failed to advance reservation");
}

export type FriendCodeOwner = {
  id: number;
  name: string;
  high_score: string;
  icon: number;
  friend_code: string;
  /** 全体ランキングの順位。未掲載ならnull */
  rank: number | null;
};

/** 知り合いコードの持ち主を調べる(追加前の確認用)。見つからなければAcquaintanceNotFoundErrorを投げる */
export async function lookupFriendCode(code: string): Promise<FriendCodeOwner> {
  const res = await fetch(`/api/friend-codes/${encodeURIComponent(code)}`);
  if (res.status === 404) throw new AcquaintanceNotFoundError("user not found");
  if (!res.ok) throw new Error("failed to look up friend code");
  return (await res.json()) as FriendCodeOwner;
}

export type CollectionRecord = {
  /** デブリの種類数 */
  total: number;
  /** 回収したデブリ(種類名と、最初に回収した日時)。回収した順 */
  found: { debris: string; found_at: string }[];
};

/** 自分が回収したデブリ(コレクション)をmantleから取得する */
export async function fetchCollection(userId: number): Promise<CollectionRecord> {
  const res = await fetch(`/api/users/${userId}/collection`);
  if (!res.ok) throw new Error("failed to fetch collection");
  return (await res.json()) as CollectionRecord;
}
