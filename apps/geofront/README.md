# geofront

TanStack Start(React 19 + Vite, Nitro/Vinxiなしのネイティブ構成)で作るSSRアプリ。

`/`はPod設定ホーム(軌道・シューティング側) ⇄ 降下演出 ⇄ 在庫管理端末ホーム(地上・謎解き側)の通し画面。デザインの基準はDesignキャンバス「OCF アプリ統一デザイン」の「B×C 試作｜通し」(BC-Flow)。スタイルは`src/styles.css`に集約していて、風景やPodの位置は390px幅基準の座標に`--u`(=画面幅/390)を掛けて合わせている。

## 開発

リポジトリルート(pnpm workspace)で依存解決する。

```sh
pnpm install
pnpm --filter geofront dev
```

ルート定義は`src/routes/`以下のファイルを置くと自動で`src/routeTree.gen.ts`に反映される(`dev`実行中は自動生成、手動で生成したい場合は`pnpm --filter geofront generate-routes`)。`routeTree.gen.ts`はコミット対象。

初回アクセス時のユーザー登録(`src/lib/current-user.ts`)やPod設定.appのなまえ変更は[mantle](../mantle)の`/api/users`を叩く。mantleは外部公開しない内部APIなので、mccと同じく`/api`をvite(dev/preview)でプロキシする(`vite.config.ts`)。ローカル開発時は`http://localhost:8081`(mantleをローカルで起動した場合のデフォルトポート)にプロキシする。別ポートで動かす場合は`GEOFRONT_API_PROXY`環境変数で上書きできる。

## デプロイ

TanStack StartのVite-nativeビルドは`dist/server/server.js`を裸のFetch APIハンドラとして出力するだけで、自力でHTTPリスナーを立てない。そのため本番でも`vite preview`で起動する(`@tanstack/start-plugin-core`が`configurePreviewServer`プラグインでそのハンドラをsrvx経由のNode HTTPサーバーとしてラップしてくれる、questboard/apps/webと同じ構成)。これにより実行時もvite本体とプラグイン群(devDependencies含む)をnode_modulesに残す必要がある。pnpm workspace全体をruntimeイメージにそのままコピーしているのはこのため(`pnpm deploy`は.gitignore対象の`dist/`を落としてしまうため使っていない)。

Dockerビルドは、ArcランナーのDockerビルド環境がnpmレジストリに出られないため、pnpm workspaceのロックファイルを元に`pnpm fetch`で温めたstore/メタデータキャッシュを`--offline`で使う(mcc/questrecordと同じ構成、CIが自動でやる)。ビルドコンテキストはworkspaceルート。ローカルでイメージをビルドする場合(リポジトリルートで実行):

```sh
docker run --rm -v "$(pwd)":/app -w /app -e XDG_CACHE_HOME=/app/.pnpm-cache node:24.21.0-bookworm-slim sh -c "corepack enable && pnpm fetch --store-dir ./.pnpm-store"
docker build -f apps/geofront/Dockerfile -t geofront .
rm -rf .pnpm-store .pnpm-cache
```

k8s上のliveness/readinessは専用のヘルスチェック用エンドポイントを作らず、SSRされる`/`自体をプローブする(mcc/mantleの`/healthz`パターンは踏襲していない簡易対応)。
