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
-- 入ると双方向で自動追加される。名前指定での手動追加は追加した側の一方向のみ。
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

-- state: チーム(予約)の進行状況。
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT 'ready'
    CHECK (state IN ('ready', 'playing', 'completed', 'cancelled'));

-- pod_id: クルーが使用する物理Podの識別番号。
ALTER TABLE attendees ADD COLUMN IF NOT EXISTS pod_id BIGINT;

-- チーム(予約)内では同じPodを複数のクルーに割り当てられない(user_idと同様)。
CREATE UNIQUE INDEX IF NOT EXISTS attendees_reservation_id_pod_id_key
    ON attendees (reservation_id, pod_id);
