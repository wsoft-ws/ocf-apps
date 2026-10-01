# mcc

OCF(アトラクション)の予約を管理する社内向け管理画面。Vite + React + react-router + TanStack Query + shadcn/ui([account/apps/mcc](https://github.com/wsoft-ws/account)と同じ構成)。[mantle](../mantle)のREST APIを`/api`配下で呼び出す。

mantleは外部公開しない内部APIで、本番のk8sではこのアプリのnginxが`/api`を同じnamespace内の`mantle` Serviceへreverse proxyする(`nginx.conf`参照)。

## 開発

```sh
npm install
npm run dev
```

ローカル開発時はViteの開発サーバーが`/api`を`http://localhost:8081`(mantleをローカルで起動した場合のデフォルトポート)にプロキシする(`vite.config.ts`)。別ポートで動かす場合は`MCC_API_PROXY`環境変数で上書きできる。mantleの起動方法は[apps/mantle/README.md](../mantle/README.md)を参照。

## デプロイ

Dockerビルドは、ArcランナーのDockerビルド環境がnpmレジストリに出られないため`.npm`キャッシュを事前に温めて`--offline`で使う(questrecordと同じ構成、CIが自動でやる)。`.npm`はDockerfileのビルドステージ(`node:24.21.0-bookworm-slim`)と同じOS/archで温める必要がある(vite依存のrolldownがネイティブバインディングを持つため、macOSで温めたキャッシュはLinuxコンテナ内では使えない)。ローカルでイメージをビルドする場合:

```sh
docker run --rm -v "$(pwd)":/app -w /app node:24.21.0-bookworm-slim npm ci --cache .npm
rm -rf node_modules
docker build -t mcc .
```
