# mantle

OCF(アトラクション)の予約を管理する Go 製 REST API サーバー。外部 PostgreSQL に予約(`reservations`)、予約者(`attendees`)、ユーザー(`users`)を保存する。

外部に公開しない内部APIで、[apps/mcc](../mcc)のnginxが`/api`配下をこのサービスにreverse proxyする。

## 環境変数

- `DATABASE_URL`(必須): PostgreSQL接続文字列。例: `postgres://user:pass@host:5432/dbname?sslmode=disable`
- `PORT`(任意): リッスンポート。デフォルト `80`。

起動時に `schema.sql` の内容(`CREATE TABLE IF NOT EXISTS`)を自動適用する。

## 開発

```sh
# PostgreSQLを起動
docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:16-alpine

# サーバー起動
DATABASE_URL="postgres://postgres:postgres@localhost:5432/postgres?sslmode=disable" go run .

# テスト(実DBに対して実行。未設定ならskip)
TEST_DATABASE_URL="postgres://postgres:postgres@localhost:5432/postgres?sslmode=disable" go test ./...
```

## API

| Method | Path                              | 説明                               |
| ------ | ---------------------------------- | ---------------------------------- |
| GET    | `/healthz`                         | ヘルスチェック(DB疎通確認)        |
| POST   | `/api/reservations`                | 予約作成 `{visit_at, issuer}`      |
| GET    | `/api/reservations`                | 予約一覧                           |
| GET    | `/api/reservations/{id}`           | 予約詳細(予約者一覧を含む)        |
| PATCH  | `/api/reservations/{id}`           | 予約更新 `{visit_at?, issuer?, state?}` |
| DELETE | `/api/reservations/{id}`           | 予約削除(予約者も連動削除)        |
| POST   | `/api/reservations/{id}/attendees` | 予約者を1件追加                    |
| PATCH  | `/api/attendees/{id}`              | 予約者にユーザーを割り当て `{user_id}` |
| DELETE | `/api/attendees/{id}`              | 予約者を1件削除                    |
| POST   | `/api/users`                       | ユーザー作成 `{nickname, high_score?, ranked?, warhead?, icon?}` |
| GET    | `/api/users`                       | ユーザー一覧                       |
| GET    | `/api/users/{id}`                  | ユーザー詳細                       |
| PATCH  | `/api/users/{id}`                  | ユーザー更新 `{nickname?, high_score?, ranked?, warhead?, icon?}` |
| GET    | `/api/users/{id}/ranking`          | ランキング(上位15人・自分の周囲15人・知り合い・今日のベスト15人・掲載人数) |
| POST   | `/api/users/{id}/acquaintances`    | 知り合いコードで知り合いを追加 `{code}` |
| GET    | `/api/users/{id}/reservation`      | ユーザーが入っているチーム(予約、キャンセル済みは除く)。形は予約詳細と同じ |
| GET    | `/api/friend-codes/{code}`         | 知り合いコードの持ち主(追加前の確認用) |

`visit_at` / `issued_at` は RFC3339 形式(例: `2026-11-01T10:00:00Z`)。`high_score` は bigint を精度保持するため文字列で送受信する(例: `"123456789012"`)。

ユーザーには登録時に4文字の知り合いコード(`friend_code`)が払い出される。`warhead`(特殊弾頭)は0〜3、`icon`(ランキングに出すPodアイコン)は0〜9。

ユーザーは複数のチーム(予約)のクルーに割り当てられるが、同じチーム内で同じユーザーを複数のクルーに割り当てることはできない(`attendees (reservation_id, user_id)` のユニーク制約)。

`state`(チームの進行状況)は `ready`(デフォルト) / `playing` / `completed` / `cancelled` のいずれか。
