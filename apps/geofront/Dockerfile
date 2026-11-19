# syntax=docker/dockerfile:1

# alpine(musl)だとvite依存のrolldownのネイティブバインディングがnpmの
# optionalDependencies解決バグ(https://github.com/npm/cli/issues/4828)で
# 見つからず壊れるため、CIランナーと同じglibc系(bookworm-slim)を使う。
#
# ビルドコンテキストはリポジトリルート(pnpm workspace全体)。
FROM node:26.13.1-bookworm-slim AS build
WORKDIR /app
# Node 26ではcorepackが同梱されなくなったため、明示的にインストールする。
RUN npm install -g corepack@latest && corepack enable
# `pnpm fetch`で温めたキャッシュのメタデータはレジストリURLに紐づく。ワークフロー側は
# npm.flatt.techを向けてfetchしているため、--offlineインストールでも同じレジストリを
# 設定してキャッシュキーを合わせる(認証は不要なのでトークンはイメージに含めない)。
RUN npm config set registry https://npm.flatt.tech/
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY apps/geofront/package.json apps/geofront/package.json
COPY apps/mcc/package.json apps/mcc/package.json
# .pnpm-store/.pnpm-cacheはCI(ワークフロー側)が事前に`pnpm fetch`で温めた
# オフラインキャッシュ(.pnpm-cacheにはレジストリのメタデータとsupply-chain
# policyの検証結果が入り、これがないと--offlineでもメタデータ取得で失敗する)。
# ArcランナーのDockerビルド環境はnpmレジストリに出られないため--offlineで使う。
COPY .pnpm-store ./.pnpm-store
COPY .pnpm-cache ./.pnpm-cache
RUN XDG_CACHE_HOME=./.pnpm-cache pnpm install --frozen-lockfile --offline --store-dir ./.pnpm-store \
    && rm -rf ./.pnpm-store ./.pnpm-cache
COPY apps/geofront apps/geofront
# VITE_SENTRY_DSN/VITE_SENTRY_ENVIRONMENTはビルド時にクライアントバンドルへ
# 静的に埋め込まれる(Viteの仕様上、import.meta.env.VITE_*はビルド後に差し替え
# られないため)。
ARG VITE_SENTRY_DSN
ARG VITE_SENTRY_ENVIRONMENT
# シークレットではなくprod/stg共通の値なので、ビルドargを渡さなくても
# このデフォルトが焼き込まれる。
ARG VITE_OTEL_EXPORTER_OTLP_ENDPOINT=https://dash.wsnet.jp/otlp
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN \
    VITE_SENTRY_ENVIRONMENT=$VITE_SENTRY_ENVIRONMENT \
    VITE_OTEL_EXPORTER_OTLP_ENDPOINT=$VITE_OTEL_EXPORTER_OTLP_ENDPOINT
RUN pnpm --filter geofront run build

# TanStack StartのVite-nativeビルド(Nitro/Vinxiなし)はdist/server/server.jsを
# 裸のFetch APIハンドラとして出力するだけで、自力でHTTPリスナーを立てない。
# `vite preview`に同梱される`configurePreviewServer`プラグインがそのハンドラを
# srvxでラップして実際のNode HTTPサーバーとして動かす仕組みなので、実行時も
# vite本体とvite.config.tsが参照するプラグイン群(devDependencies含む)を
# node_modulesに残したまま使う。pnpm deployは.gitignore対象のdist/を落として
# しまうため使わず、workspaceディレクトリ全体(symlinkの相対パスが崩れない形)を
# そのままruntimeへコピーする。
FROM node:26.13.1-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080 \
    HOST=0.0.0.0
COPY --from=build --chown=node:node /app /app
WORKDIR /app/apps/geofront
USER node
EXPOSE 8080
# 本番コンテナはread-onlyファイルシステムで動くため、デフォルトの
# `--configLoader bundle`(esbuildでconfigをバンドルしてnode_modules/.vite-temp/
# に書き出す)はEROFSで失敗する。`runner`はその場でconfigを評価し一時ファイルを
# 書かないため、read-only環境でも動く。
CMD ["node_modules/.bin/vite", "preview", "--port", "8080", "--host", "0.0.0.0", "--configLoader", "runner"]
