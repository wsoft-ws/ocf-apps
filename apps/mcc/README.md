# mcc

OCF(アトラクション)の予約を管理する社内向け管理画面。Vite + React + TanStack Router/Query。[mantle](../mantle)のREST APIをブラウザから直接叩く(認証なし、内部利用前提)。

## 開発

```sh
npm install
npm run dev
```

`public/config.js`で参照先mantle APIのURLを変更できる(デフォルトは`http://localhost:8081`)。mantleをローカルで起動しておくこと([apps/mantle/README.md](../mantle/README.md)参照)。

## デプロイ

`npm run build`で静的ファイルを生成し、nginxで配信する。`config.js`はk8sのConfigMap(`k8s/base/mcc/configmap.yaml`、環境ごとにocf-release側でoverlayされる)でビルド後に上書きされるため、ビルド時にAPIのURLを埋め込む必要はない。

Dockerビルドは、ArcランナーのDockerビルド環境がnpmレジストリに出られないため`.npm`キャッシュを事前に温めて`--offline`で使う(questrecordと同じ構成、CIが自動でやる)。`.npm`はDockerfileのビルドステージ(`node:24.21.0-bookworm-slim`)と同じOS/archで温める必要がある(vite依存のrolldownがネイティブバインディングを持つため、macOSで温めたキャッシュはLinuxコンテナ内では使えない)。ローカルでイメージをビルドする場合:

```sh
docker run --rm -v "$(pwd)":/app -w /app node:24.21.0-bookworm-slim npm ci --cache .npm
rm -rf node_modules
docker build -t mcc .
```
