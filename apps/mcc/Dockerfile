# syntax=docker/dockerfile:1

# alpine(musl)だとvite依存のrolldownのネイティブバインディングがnpmの
# optionalDependencies解決バグ(https://github.com/npm/cli/issues/4828)で
# 見つからず壊れるため、CIランナーと同じglibc系(bookworm-slim)を使う。
#
# ビルドコンテキストはリポジトリルート(pnpm workspace全体)。
FROM node:24.22.1-bookworm-slim AS build
WORKDIR /app
RUN corepack enable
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
RUN pnpm --filter mcc run build

FROM nginxinc/nginx-unprivileged:1.31.6-trixie@sha256:1d26a516fb93b18f9c0214dc9c645054486e516f13ff09ef63d5bd5c622278a2
COPY apps/mcc/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/mcc/dist /usr/share/nginx/html
EXPOSE 8080
