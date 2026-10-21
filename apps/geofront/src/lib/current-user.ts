const STORAGE_KEY = "ocf.user";

export type CurrentUser = { id: number; nickname: string };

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
    return raw ? (JSON.parse(raw) as CurrentUser) : null;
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

// 初回マウント時に複数のコンポーネントが同時にensureUser()を呼んでも、
// POST /api/usersが1回だけ飛ぶようにするための進行中リクエストの共有。
let inflight: Promise<CurrentUser> | null = null;

/** 初回アクセス時にmantleへユーザー登録し、以後はlocalStorageのIDを使い回す */
export async function ensureUser(): Promise<CurrentUser> {
  const stored = getStoredUser();
  if (stored) return stored;
  if (inflight) return inflight;

  inflight = (async () => {
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nickname: randomNickname() }),
    });
    if (!res.ok) throw new Error("failed to register user");
    const user = (await res.json()) as CurrentUser;
    setStoredUser(user);
    return user;
  })();

  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}

export async function updateNickname(id: number, nickname: string): Promise<CurrentUser> {
  const res = await fetch(`/api/users/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nickname }),
  });
  if (!res.ok) throw new Error("failed to update nickname");
  const user = (await res.json()) as CurrentUser;
  setStoredUser(user);
  return user;
}
