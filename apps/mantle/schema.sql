CREATE TABLE IF NOT EXISTS reservations (
    id BIGSERIAL PRIMARY KEY,
    visit_at TIMESTAMPTZ NOT NULL,
    issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    issuer TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attendees (
    id BIGINT PRIMARY KEY,
    reservation_id BIGINT NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
    nickname TEXT
);

ALTER TABLE attendees ADD COLUMN IF NOT EXISTS nickname TEXT;
ALTER TABLE attendees ALTER COLUMN id DROP DEFAULT;

CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    nickname TEXT NOT NULL,
    high_score BIGINT NOT NULL DEFAULT 0
);

ALTER TABLE attendees ADD COLUMN IF NOT EXISTS user_id BIGINT REFERENCES users(id);

-- チーム(予約)内では同じユーザーを複数のクルーに割り当てられない。NULLは
-- 複数行存在できる(ユニーク制約上NULLは互いに区別される)ので、未割り当ての
-- クルーが複数あっても問題ない。
CREATE UNIQUE INDEX IF NOT EXISTS attendees_reservation_id_user_id_key
    ON attendees (reservation_id, user_id);

-- ranked: ランキングに掲載するか。warhead: 特殊弾頭の種類(0~3、範囲はアプリ層で検証)。
ALTER TABLE users ADD COLUMN IF NOT EXISTS ranked BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS warhead SMALLINT NOT NULL DEFAULT 0;

-- 知り合い: user_idから見てacquaintance_idが知り合い。同じチーム(reservation)に
-- 入ると双方向で自動追加される。知り合いコードでの手動追加は追加した側の一方向のみ。
CREATE TABLE IF NOT EXISTS acquaintances (
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    acquaintance_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, acquaintance_id),
    CHECK (user_id != acquaintance_id)
);

-- acquaintancesテーブル導入前にチームが組まれていた既存メンバー分を、
-- attendeesの自己結合で埋める(ON CONFLICT DO NOTHINGなので毎起動実行しても安全)。
INSERT INTO acquaintances (user_id, acquaintance_id)
SELECT DISTINCT a1.user_id, a2.user_id
FROM attendees a1
JOIN attendees a2 ON a1.reservation_id = a2.reservation_id AND a1.user_id != a2.user_id
WHERE a1.user_id IS NOT NULL AND a2.user_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- icon: ランキングに表示するPodアイコンの種類(0~10、範囲はアプリ層で検証)。
ALTER TABLE users ADD COLUMN IF NOT EXISTS icon SMALLINT NOT NULL DEFAULT 0;

-- friend_code: 知り合いとして追加してもらうための4文字のコード。0/O・1/I/Lなど
-- 読み間違えやすい文字は使わない。新規ユーザーには列のデフォルトで払い出し、
-- 衝突した場合はアプリ層(createUser)で作り直す。
CREATE OR REPLACE FUNCTION random_friend_code() RETURNS TEXT LANGUAGE sql VOLATILE AS $$
    SELECT string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
    FROM generate_series(1, 4)
$$;
ALTER TABLE users ADD COLUMN IF NOT EXISTS friend_code TEXT;

-- 既存ユーザー(コード導入前に登録した人)に、重複しないコードを払い出す。
DO $$
BEGIN
    LOOP
        UPDATE users SET friend_code = random_friend_code()
        WHERE friend_code IS NULL
           OR friend_code IN (SELECT friend_code FROM users GROUP BY friend_code HAVING count(*) > 1);
        EXIT WHEN NOT EXISTS (SELECT 1 FROM users WHERE friend_code IS NULL)
              AND NOT EXISTS (SELECT 1 FROM users GROUP BY friend_code HAVING count(*) > 1);
    END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS users_friend_code_key ON users (friend_code);
ALTER TABLE users ALTER COLUMN friend_code SET DEFAULT random_friend_code();
ALTER TABLE users ALTER COLUMN friend_code SET NOT NULL;

-- state: チーム(予約)の進行状況。
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT 'ready'
    CHECK (state IN ('ready', 'playing', 'completed', 'cancelled'));

-- pod_id: クルーが使用する物理Podの識別番号。
ALTER TABLE attendees ADD COLUMN IF NOT EXISTS pod_id BIGINT;

-- チーム(予約)内では同じPodを複数のクルーに割り当てられない(user_idと同様)。
CREATE UNIQUE INDEX IF NOT EXISTS attendees_reservation_id_pod_id_key
    ON attendees (reservation_id, pod_id);

-- daily_high_score: その日(JST)のベストスコア。daily_score_date(JST)が今日でなければ
-- 実質0として扱う(更新時にアプリ層で日替わりリセットする。バッチ処理は不要)。
ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_high_score BIGINT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_score_date DATE;

-- score/shots_fired/shots_hit/hits: ゲーム終了時にshuttleから送られるプレイ結果。
-- hitsは何を何回撃ったか(デブリ・小惑星・コレクション等)をname→countで保持する。
ALTER TABLE attendees ADD COLUMN IF NOT EXISTS score BIGINT NOT NULL DEFAULT 0;
ALTER TABLE attendees ADD COLUMN IF NOT EXISTS shots_fired INT NOT NULL DEFAULT 0;
ALTER TABLE attendees ADD COLUMN IF NOT EXISTS shots_hit INT NOT NULL DEFAULT 0;
ALTER TABLE attendees ADD COLUMN IF NOT EXISTS hits JSONB NOT NULL DEFAULT '{}'::jsonb;

-- crown_unlocked: デイリーランキングで1位になったことがあるか。trueならPodアイコンのクラウン(9)を選べる。
-- 一度trueになったら戻さない。
ALTER TABLE users ADD COLUMN IF NOT EXISTS crown_unlocked BOOLEAN NOT NULL DEFAULT false;

-- collected_debris: ユーザーが回収したコレクションのデブリ(最初に回収した日時)。
-- ゲームの結果のhitsにデブリの種類名があれば追加する。種類名の一覧はアプリ層(collection.go)で持つ。
CREATE TABLE IF NOT EXISTS collected_debris (
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    debris TEXT NOT NULL,
    found_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, debris)
);
