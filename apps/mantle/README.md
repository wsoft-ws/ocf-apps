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

エンドポイント一覧・リクエスト/レスポンスの形は [`openapi.yaml`](./openapi.yaml) を参照([Swagger Editor](https://editor.swagger.io/)に貼ると見やすい)。`routes()`(`reservations.go`)と内容がずれていないか、ハンドラを変更したときはあわせて更新すること。

ユーザーは複数のチーム(予約)のクルーに割り当てられるが、同じチーム内で同じユーザーを複数のクルーに割り当てることはできない(`attendees (reservation_id, user_id)` のユニーク制約)。
