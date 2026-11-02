# geofront

TanStack Start(React 19 + Vite, Nitro/Vinxiなしのネイティブ構成)で作るSSRアプリ。

シューティング(軌道・人事部)と謎解き(地上・在庫管理部)の2つのアプリ。デザインの基準はDesignキャンバス「OCF アプリ統一デザイン」の「全体像」ページ。

| パス | 画面 |
| --- | --- |
| `/recruit?id=クルーID` | 求人票のQRから開く。現在のユーザーをクルーに紐付けてPod設定(`/blast`)へ直接進む |
| `/blast/ticket` | 採用通知(自分のチームの集合時間など。集合時間の10分前までは受付前の表示) |
| `/blast` | Pod設定(シューティング側のホーム) |
| `/blast/mission` | ミッション |
| `/blast/collection` | コレクション |
| `/blast/ranking` | ランキング(`?view=friends`で知り合い、`?view=daily`でデイリー。デイリーは準備中) |
| `/mistery/shift` | 本日の勤務予定(新人IDカードのQRから開く予約確認。集合時間の10分前までは業務を開始できない) |
| `/mistery` | チャット(謎解き側のホーム。物語と回答ドック、真相・申請書・Pod隊の演出・書き置き・業務完了もここに届く) |
| `/mistery/loan` | 最終問題の在庫貸出申請書(真相のあとだけ開ける) |
| `/mistery/records` | 記録一覧(答えを入れると届く) |
| `/mistery/records/$record` | 記録の詳細 |
| `/mistery/items` | 遺留品(受付で渡すクリアファイルの中身) |
| `/mistery/map` | 館内図 |

`/`は`/blast`へリダイレクトする。全画面は`src/routes/_stage.tsx`のレイアウト(`components/flow/stage.tsx`)の中に入り、右上の移動ボタンで降下・上昇演出つきで反対側のホームへ移る。軌道側か地上側かはURL(`/mistery`配下かどうか)で決まる。

各画面は`components/screen.tsx`の`Screen`で、ヘッダーの高さ・絵・本文の重なりを指定して組む。スタイルは`src/styles.css`に集約していて、風景やPodの位置は390px幅基準の座標に`--u`(=画面幅/390)を掛けて合わせている。画面に出す文言や数値は`src/data/`にあり、謎解きの物語は台本(Claude Docs「OCF 第2部「円盤と帰り道」謎解き台本」)に合わせてある。申請書を出すと、シューティングの予約の有無にかかわらずPod隊が帰り道のデブリを片付ける演出が流れ、そのまま翌朝の書き置きへ進む(謎解きだけでも最後まで遊べる)。ヘッダーの「シューティングへ」は申請書を出したあとに開く。

## 開発

リポジトリルート(pnpm workspace)で依存解決する。

```sh
pnpm install
pnpm --filter geofront dev
```

ルート定義は`src/routes/`以下のファイルを置くと自動で`src/routeTree.gen.ts`に反映される(`dev`実行中は自動生成、手動で生成したい場合は`pnpm --filter geofront generate-routes`)。`routeTree.gen.ts`はコミット対象。

初回アクセス時のユーザー登録(`src/lib/current-user.ts`)やPod設定.appのなまえ変更は[mantle](../mantle)の`/api/users`を叩く。mantleは外部公開しない内部APIなので、mccと同じく`/api`をvite(dev/preview)でプロキシする(`vite.config.ts`)。ローカル開発時は`http://localhost:8081`(mantleをローカルで起動した場合のデフォルトポート)にプロキシする。別ポートで動かす場合は`GEOFRONT_API_PROXY`環境変数で上書きできる。

## OpenTelemetry

`VITE_OTEL_EXPORTER_OTLP_ENDPOINT`を設定するとトレースを送る(`src/otel.ts`)。fetch・初回読み込みの自動計装に加えて、サーバー(mantle)には届かない画面上の出来事を`trackEvent`で長さ0のスパンとして送る(コレクター側でメトリクス化する前提)。

- `geofront.page_view`: 画面遷移(`ocf.page.route`/`from`)
- 謎解き(`src/lib/mistery-progress.ts`、どれも予約番号`ocf.reservation.id`・テーブル番号`ocf.mistery.table_id`(未割り当ては-1)・段階・チェックポイント・スタッフ操作か`ocf.mistery.by_staff`を属性に持つ): `mistery.work_started`、`mistery.answer`(回答のたびに1件。`ocf.mistery.answer.result`=correct/wrong/duplicate/empty/s508、入れた答え`ocf.mistery.answer.text`)、`mistery.question_solved`(問題ごとの正解)、`mistery.stage_advanced`、`mistery.hint_shown`、`mistery.record_opened`、`mistery.floor_changed`、`mistery.loan_submitted`(まちがえた欄)、`mistery.cleared`(クリアタイム・ヒント回数)、スタッフ操作の`mistery.staff.*`
- 回答・正解・申請書のスパンには問題ごとの属性も付く: `ocf.mistery.question`(`q1`〜`q5`、②は曜日付きの`q2-mon`等、申請書は`final`、書き置きは`hi`)、`ocf.mistery.attempt`(何回目の回答か)、`ocf.mistery.question.wrong_count`(それまでにまちがえた回数)、`ocf.mistery.question.seconds`(その問題が出てからの秒数。段階が変わった時刻から測る。②の3つの回答枠は段階②の開始から)。回数と秒数は端末ごとに数える(チームの合計はスパンを予約番号で集計する)

Grafana(Tempo)のTraceQL例:

```
# テーブル3の回答をすべて(問題・結果・入れた答え・秒数を表で見る)
{ name = "mistery.answer" && span.ocf.mistery.table_id = 3 } | select(span.ocf.mistery.question, span.ocf.mistery.answer.result, span.ocf.mistery.answer.text, span.ocf.mistery.question.seconds)

# 各問題を何回まちがえて何秒で解いたか(スタッフの「正解を入力」は除く)
{ name = "mistery.question_solved" && span.ocf.mistery.by_staff = false } | select(span.ocf.reservation.id, span.ocf.mistery.table_id, span.ocf.mistery.question, span.ocf.mistery.question.wrong_count, span.ocf.mistery.question.seconds)
```


## デプロイ

TanStack StartのVite-nativeビルドは`dist/server/server.js`を裸のFetch APIハンドラとして出力するだけで、自力でHTTPリスナーを立てない。そのため本番でも`vite preview`で起動する(`@tanstack/start-plugin-core`が`configurePreviewServer`プラグインでそのハンドラをsrvx経由のNode HTTPサーバーとしてラップしてくれる、questboard/apps/webと同じ構成)。これにより実行時もvite本体とプラグイン群(devDependencies含む)をnode_modulesに残す必要がある。pnpm workspace全体をruntimeイメージにそのままコピーしているのはこのため(`pnpm deploy`は.gitignore対象の`dist/`を落としてしまうため使っていない)。

Dockerビルドは、ArcランナーのDockerビルド環境がnpmレジストリに出られないため、pnpm workspaceのロックファイルを元に`pnpm fetch`で温めたstore/メタデータキャッシュを`--offline`で使う(mcc/questrecordと同じ構成、CIが自動でやる)。ビルドコンテキストはworkspaceルート。ローカルでイメージをビルドする場合(リポジトリルートで実行):

```sh
docker run --rm -v "$(pwd)":/app -w /app -e XDG_CACHE_HOME=/app/.pnpm-cache node:24.21.0-bookworm-slim sh -c "corepack enable && pnpm fetch --store-dir ./.pnpm-store"
docker build -f apps/geofront/Dockerfile -t geofront .
rm -rf .pnpm-store .pnpm-cache
```

k8s上のliveness/readinessは専用のヘルスチェック用エンドポイントを作らず、SSRされる`/`自体をプローブする(mcc/mantleの`/healthz`パターンは踏襲していない簡易対応)。
