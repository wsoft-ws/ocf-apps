-- friend_code: 知り合いとして追加してもらうための4文字のコード。0/O・1/I/Lなど
-- 読み間違えやすい文字は使わない。
CREATE OR REPLACE FUNCTION random_friend_code() RETURNS TEXT LANGUAGE sql VOLATILE AS $$
    SELECT string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
    FROM generate_series(1, 4)
$$;

CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    -- icon: ランキングに表示するPodアイコンの種類(0~10、範囲はアプリ層で検証)。
    icon SMALLINT NOT NULL DEFAULT 0,
    friend_code TEXT NOT NULL DEFAULT random_friend_code()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_friend_code_key ON users (friend_code);

-- user_shooting: シューティング(アトラクション)関連のユーザー状態。usersと1:1。
-- warhead: 特殊弾頭の種類(0~3、範囲はアプリ層で検証)。
-- daily_high_score/daily_score_date: その日(JST)のベストスコア。daily_score_date(JST)が
-- 今日でなければ実質0として扱う(更新時にアプリ層で日替わりリセットする。バッチ処理は不要)。
CREATE TABLE IF NOT EXISTS user_shooting (
    user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    ranked BOOLEAN NOT NULL DEFAULT true,
    warhead SMALLINT NOT NULL DEFAULT 0,
    achievement_ids BIGINT[] NOT NULL DEFAULT '{}',
    collectable_ids BIGINT[] NOT NULL DEFAULT '{}',
    high_score BIGINT NOT NULL DEFAULT 0,
    daily_high_score BIGINT NOT NULL DEFAULT 0,
    daily_score_date DATE
);

-- user_friends: user_idから見てfriend_idが知り合い。同じチーム(reserv)に
-- 入ると双方向で自動追加される。知り合いコードでの手動追加は追加した側の一方向のみ。
CREATE TABLE IF NOT EXISTS user_friends (
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    friend_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, friend_id),
    CHECK (user_id != friend_id)
);

-- reserv: アトラクションの予約。type(mistery/shooting)でどちらのアトラクションか1つに決まる。
CREATE TABLE IF NOT EXISTS reserv (
    id BIGSERIAL PRIMARY KEY,
    visit_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    issuer TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'accepted'
        CHECK (status IN ('accepted', 'playing', 'done', 'canceled', 'error')),
    type TEXT NOT NULL CHECK (type IN ('mistery', 'shooting'))
);

-- done_at: statusがdoneになった時刻。会場モニターが「最後に終わったグループ」を
-- visit_at(予定時刻)ではなく実際の完了順で選ぶために使う。
ALTER TABLE reserv ADD COLUMN IF NOT EXISTS done_at TIMESTAMPTZ;

-- playing_at: statusが初めてplayingになった時刻(acceptedへ戻すと消える)。
-- 受付(created_at)から開始までの待ち時間・開始から完了(done_at)までのプレイ時間を
-- メトリクス(metrics.go)で測るために使う。
ALTER TABLE reserv ADD COLUMN IF NOT EXISTS playing_at TIMESTAMPTZ;

-- reserv_mistery_team: mistery型reservに1行だけ対応する付帯情報(reservと1:1)。
CREATE TABLE IF NOT EXISTS reserv_mistery_team (
    reserv_id BIGINT PRIMARY KEY REFERENCES reserv(id) ON DELETE CASCADE,
    table_id BIGINT,
    checkpoint_id BIGINT
);

-- progress: チームで共有する進行状態(JSONB)。mistery-progress.tsのProgressのうち、
-- 複数端末間で合わせる必要がある項目のみ(stage/found/approved/booked/
-- cleared_at/started_at/hints_used)。hintsShown等の端末ローカルなUI状態は含めない。
-- hints_usedはチームで一度でも開いたヒントのキーで、mccの謎解き管理でヒント回数を出す。
ALTER TABLE reserv_mistery_team ADD COLUMN IF NOT EXISTS progress JSONB;

-- checkpoint_at: 今のcheckpoint_idになった時刻。チェックポイントごとの滞在時間を
-- メトリクス(metrics.go)で測るために使う。
ALTER TABLE reserv_mistery_team ADD COLUMN IF NOT EXISTS checkpoint_at TIMESTAMPTZ;

-- reserv_member: チームの空き枠/割り当て済みメンバー。user_idは未割り当てを許容する
-- (予約登録後、ユーザーがセルフサービスで割り当てるため)。人数上限はテーブル構造では
-- 持たず、shootingのみアプリ層のCOUNTチェックで3名までに制限する(misteryは上限なし)。
CREATE TABLE IF NOT EXISTS reserv_member (
    id BIGSERIAL PRIMARY KEY,
    reserv_id BIGINT NOT NULL REFERENCES reserv(id) ON DELETE CASCADE,
    user_id BIGINT REFERENCES users(id)
);

-- チーム内では同じユーザーを複数のメンバーに割り当てられない。NULLは複数行存在できる
-- (ユニーク制約上NULLは互いに区別される)ので、未割り当ての枠が複数あっても問題ない。
CREATE UNIQUE INDEX IF NOT EXISTS reserv_member_reserv_id_user_id_key
    ON reserv_member (reserv_id, user_id);

-- reserv_shooting_member: shooting型reservのメンバーに1:1で対応する付帯情報
-- (1予約1プレイ固定でリトライ不可のため1:1でよい)。reserv_idはpod_id重複チェック用に
-- 冗長に持たせる(reserv_member経由のJOINを避けるため)。
-- result: 何を何回撃ったか等(デブリ・小惑星・コレクション等をname→countで保持)。
CREATE TABLE IF NOT EXISTS reserv_shooting_member (
    reserv_member_id BIGINT PRIMARY KEY REFERENCES reserv_member(id) ON DELETE CASCADE,
    reserv_id BIGINT NOT NULL REFERENCES reserv(id) ON DELETE CASCADE,
    pod_id BIGINT,
    result JSONB NOT NULL DEFAULT '{}'::jsonb,
    score BIGINT NOT NULL DEFAULT 0
);

-- チーム内では同じPodを複数のメンバーに割り当てられない。
CREATE UNIQUE INDEX IF NOT EXISTS reserv_shooting_member_reserv_id_pod_id_key
    ON reserv_shooting_member (reserv_id, pod_id);

-- attraction_settings: アトラクション(type)単位の運営設定。行が無いtypeはデフォルト
-- (continuous_operation=false)として扱う。
-- continuous_operation: 時間枠を使わず随時受け付ける運行形態かどうか。trueの間、
-- 会場モニターは「次の空き」の代わりに「随時運行」を表示する。
CREATE TABLE IF NOT EXISTS attraction_settings (
    type TEXT PRIMARY KEY CHECK (type IN ('mistery', 'shooting')),
    continuous_operation BOOLEAN NOT NULL DEFAULT false
);

-- collected_debris: ユーザーが回収したコレクションのデブリ(最初に回収した日時)。
-- ゲームの結果のresultにデブリの種類名があれば追加する。種類名の一覧はアプリ層(collection.go)で持つ。
CREATE TABLE IF NOT EXISTS collected_debris (
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    debris TEXT NOT NULL,
    found_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, debris)
);
