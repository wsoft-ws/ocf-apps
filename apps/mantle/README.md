# mantle

OCF(アトラクション)の予約を管理する Go 製 REST API サーバー。外部 PostgreSQL に予約(`reservations`)と予約者(`attendees`)を保存する。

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

| Method | Path                          | 説明                               |
| ------ | ----------------------------- | ---------------------------------- |
| GET    | `/healthz`                    | ヘルスチェック(DB疎通確認)        |
| POST   | `/reservations`                | 予約作成 `{visit_at, issuer}`      |
| GET    | `/reservations`                | 予約一覧                           |
| GET    | `/reservations/{id}`           | 予約詳細(予約者一覧を含む)        |
| PATCH  | `/reservations/{id}`           | 予約更新 `{visit_at?, issuer?}`    |
| DELETE | `/reservations/{id}`           | 予約削除(予約者も連動削除)        |
| POST   | `/reservations/{id}/attendees` | 予約者を1件追加                    |
| DELETE | `/attendees/{id}`              | 予約者を1件削除                    |

`visit_at` / `issued_at` は RFC3339 形式(例: `2026-11-01T10:00:00Z`)。
