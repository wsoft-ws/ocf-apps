# mantle

OCF(アトラクション)の予約を管理する Go 製 REST API サーバー。外部 PostgreSQL に予約(`reserv`)、予約メンバー(`reserv_member`)、ユーザー(`users`)を保存する。予約は`mistery`(謎解き)・`shooting`(シューティング)のいずれか一方のtypeに属する。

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

## OpenTelemetry

`OTEL_EXPORTER_OTLP_ENDPOINT`を設定すると、トレース(`/v1/traces`)とメトリクス(`/v1/metrics`)をOTLP http/protobufで送る(未設定ならどちらもno-op)。HTTP(`http.server.*`、otelhttp)とDB(`db.client.*`・コネクションプール、otelpgx)の汎用メトリクスに加えて、`metrics.go`でアトラクション運営のメトリクスを出す。記録はコミット後のみで、同じ出来事はリクエストのスパンにもイベント(`ocf.*`)として付く(スパンには予約ID等も載るので、個々のチームの遷移はトレースから追える)。

予約(謎解き・シューティング共通、`ocf.reservation.type`で区別):

| メトリクス | 種類 | 内容 |
| --- | --- | --- |
| `ocf.reservation.created` / `deleted` | counter | 受付(登録)・削除 |
| `ocf.reservation.slot_full` | counter | 枠が満杯で作成/移動できなかった回数 |
| `ocf.reservation.status.transitions` | counter | statusの遷移(`from`/`to`、`advance_only`) |
| `ocf.reservation.wait.duration` | histogram(s) | 受付(`created_at`)→開始(初めてplaying) |
| `ocf.reservation.start.offset` | histogram(s) | 予定時刻(`visit_at`)と実際の開始のずれ(`timing`=early/late) |
| `ocf.reservation.play.duration` | histogram(s) | 開始(`playing_at`)→完了(done) |
| `ocf.reservation.total.duration` | histogram(s) | 受付→完了 |
| `ocf.reservation.team.size` | histogram | 開始時のクルー枠数 |
| `ocf.attendee.added` / `updated` / `removed` | counter | クルー枠の追加(自己登録か)・更新(`field`)・削除 |

謎解き:

| メトリクス | 種類 | 内容 |
| --- | --- | --- |
| `ocf.mistery.checkpoint.transitions` | counter | チェックポイントの遷移(`from`/`to`、未報告は-1) |
| `ocf.mistery.checkpoint.reached` | counter | 各チェックポイントに到達したチーム数(一度に複数進んだ場合は間も数える。ファネル用) |
| `ocf.mistery.checkpoint.duration` | histogram(s) | 各チェックポイントに滞在した時間 |
| `ocf.mistery.table.assigned` | counter | テーブルの割り当て |
| `ocf.mistery.room.found` | counter | 段階1で見つけた部屋(S508の引っかけを含む) |
| `ocf.mistery.cleared` / `clear.duration` | counter / histogram(s) | クリア数と、端末が測ったクリアタイム(`started_at`→`cleared_at`) |

シューティング(初めてdoneになったときに1ゲーム分を記録):

| メトリクス | 種類 | 内容 |
| --- | --- | --- |
| `ocf.shooting.players` | histogram | Podを割り当てられてプレイした人数 |
| `ocf.shooting.score` / `team.score` | histogram | 個人・チームのスコア |
| `ocf.shooting.accuracy` | histogram | 命中率(shotsHit/shotsFired) |
| `ocf.shooting.result` | counter | resultの各カウンター(`key`別の合計) |
| `ocf.shooting.mission.achieved` | counter | 成立したミッション(`mission`、初達成か) |
| `ocf.shooting.pod.assigned` | counter | Pod別の割り当て回数 |
| `ocf.shooting.debris.collected` / `collection.completed` | counter | 新しく回収したデブリ・コレクション全種達成 |

その他: `ocf.user.created`/`updated`、`ocf.friend.added`(`source`=code/team)、`ocf.attraction.setting.updated`、`ocf.shooting.collection.overridden`。

DBから送信ごとに集計するゲージ(再起動やレプリカ数に影響されない現在値): `ocf.reservations`(type×status、`scope`=all/today)、`ocf.reservations.overdue`(予定時刻を過ぎてもacceptedのまま)・`overdue.max_delay`、`ocf.reservations.playing.max_elapsed`、`ocf.mistery.teams`(プレイ中チームのチェックポイント別)、`ocf.users`、`ocf.shooting.daily_high_score.max`、`ocf.attraction.continuous_operation`。

## API

エンドポイント一覧・リクエスト/レスポンスの形は [`openapi.yaml`](./openapi.yaml) を参照([Swagger Editor](https://editor.swagger.io/)に貼ると見やすい)。`routes()`(`common.go`)と内容がずれていないか、ハンドラを変更したときはあわせて更新すること。

ユーザーは複数のチーム(予約)のクルーに割り当てられるが、同じチーム内で同じユーザーを複数のクルーに割り当てることはできない(`reserv_member (reserv_id, user_id)` のユニーク制約)。shooting型は1チーム最大3名(アプリ層でチェック)、mistery型は人数上限なし。

同じユーザーがmistery/shooting両方の予約に同時に入っている場合、`GET /api/users/{id}/reservation`は`type`クエリパラメータ(`mistery`/`shooting`)で絞り込める。省略すると、来場予定が最も早い(または最も直近に来場した)予約をtype不問で返す。
