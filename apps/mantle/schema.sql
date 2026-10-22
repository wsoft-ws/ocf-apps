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
