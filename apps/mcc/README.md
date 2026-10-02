# mcc

OCF(アトラクション)の予約を管理する社内向け管理画面。Vite + React + react-router + TanStack Query + shadcn/ui([account/apps/mcc](https://github.com/wsoft-ws/account)と同じ構成)。[mantle](../mantle)のREST APIを`/api`配下で呼び出す。

mantleは外部公開しない内部APIで、本番のk8sではこのアプリのnginxが`/api`を同じnamespace内の`mantle` Serviceへreverse proxyする(`nginx.conf`参照)。

## 開発

リポジトリルート(pnpm workspace)で依存解決する。

```sh
pnpm install
pnpm --filter mcc dev
```

ローカル開発時はViteの開発サーバーが`/api`を`http://localhost:8081`(mantleをローカルで起動した場合のデフォルトポート)にプロキシする(`vite.config.ts`)。別ポートで動かす場合は`MCC_API_PROXY`環境変数で上書きできる。mantleの起動方法は[apps/mantle/README.md](../mantle/README.md)を参照。

## デプロイ

Dockerビルドは、ArcランナーのDockerビルド環境がnpmレジストリに出られないため、pnpm workspaceのロックファイルを元に`pnpm fetch`で温めたstore/メタデータキャッシュを`--offline`で使う(questrecordと同じ構成、CIが自動でやる)。キャッシュはDockerfileのビルドステージ(`node:24.21.0-bookworm-slim`)と同じOS/archで温める必要がある(vite依存のrolldownがネイティブバインディングを持つため、macOSで温めたキャッシュはLinuxコンテナ内では使えない)。ビルドコンテキストはworkspaceルート。ローカルでイメージをビルドする場合(リポジトリルートで実行):

```sh
docker run --rm -v "$(pwd)":/app -w /app -e XDG_CACHE_HOME=/app/.pnpm-cache node:24.21.0-bookworm-slim sh -c "corepack enable && pnpm fetch --store-dir ./.pnpm-store"
docker build -f apps/mcc/Dockerfile -t mcc .
rm -rf .pnpm-store .pnpm-cache
```
