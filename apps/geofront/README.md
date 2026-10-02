# geofront

TanStack Start(React 19 + Vite, Nitro/Vinxiなしのネイティブ構成)で作るSSRアプリ。中身はまだ雛形で、`/`に最低限のページが1つあるだけ。

## 開発

リポジトリルート(pnpm workspace)で依存解決する。

```sh
pnpm install
pnpm --filter geofront dev
```

ルート定義は`src/routes/`以下のファイルを置くと自動で`src/routeTree.gen.ts`に反映される(`dev`実行中は自動生成、手動で生成したい場合は`pnpm --filter geofront generate-routes`)。`routeTree.gen.ts`はコミット対象。

## デプロイ

TanStack StartのVite-nativeビルドは`dist/server/server.js`を裸のFetch APIハンドラとして出力するだけで、自力でHTTPリスナーを立てない。そのため本番でも`vite preview`で起動する(`@tanstack/start-plugin-core`が`configurePreviewServer`プラグインでそのハンドラをsrvx経由のNode HTTPサーバーとしてラップしてくれる、questboard/apps/webと同じ構成)。これにより実行時もvite本体とプラグイン群(devDependencies含む)をnode_modulesに残す必要がある。pnpm workspace全体をruntimeイメージにそのままコピーしているのはこのため(`pnpm deploy`は.gitignore対象の`dist/`を落としてしまうため使っていない)。

Dockerビルドは、ArcランナーのDockerビルド環境がnpmレジストリに出られないため、pnpm workspaceのロックファイルを元に`pnpm fetch`で温めたstore/メタデータキャッシュを`--offline`で使う(mcc/questrecordと同じ構成、CIが自動でやる)。ビルドコンテキストはworkspaceルート。ローカルでイメージをビルドする場合(リポジトリルートで実行):

```sh
docker run --rm -v "$(pwd)":/app -w /app -e XDG_CACHE_HOME=/app/.pnpm-cache node:24.21.0-bookworm-slim sh -c "corepack enable && pnpm fetch --store-dir ./.pnpm-store"
docker build -f apps/geofront/Dockerfile -t geofront .
rm -rf .pnpm-store .pnpm-cache
```

k8s上のliveness/readinessは専用のヘルスチェック用エンドポイントを作らず、SSRされる`/`自体をプローブする(mcc/mantleの`/healthz`パターンは踏襲していない簡易対応)。
