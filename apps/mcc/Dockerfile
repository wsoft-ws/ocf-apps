# syntax=docker/dockerfile:1

# alpine(musl)だとvite依存のrolldownのネイティブバインディングがnpmの
# optionalDependencies解決バグ(https://github.com/npm/cli/issues/4828)で
# 見つからず壊れるため、CIランナーと同じglibc系(bookworm-slim)を使う。
#
# ビルドコンテキストはリポジトリルート(pnpm workspace全体)。
FROM node:26.13.0-bookworm-slim AS build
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
COPY apps/mcc apps/mcc
# VITE_SENTRY_DSN/VITE_SENTRY_ENVIRONMENTはビルド時にクライアントバンドルへ
# 静的に埋め込まれる(Viteの仕様上、import.meta.env.VITE_*はビルド後に差し替え
# られないため)。
ARG VITE_SENTRY_DSN
ARG VITE_SENTRY_ENVIRONMENT
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN \
    VITE_SENTRY_ENVIRONMENT=$VITE_SENTRY_ENVIRONMENT
RUN pnpm --filter mcc run build

FROM nginxinc/nginx-unprivileged:1.31.7-trixie@sha256:09b0d3eda2aa592d2487f284519419015cab010d7df16cd0fe224b585fc60eb6
COPY apps/mcc/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/mcc/dist /usr/share/nginx/html
EXPOSE 8080
