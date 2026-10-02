# syntax=docker/dockerfile:1

# alpine(musl)だとvite依存のrolldownのネイティブバインディングがnpmの
# optionalDependencies解決バグ(https://github.com/npm/cli/issues/4828)で
# 見つからず壊れるため、CIランナーと同じglibc系(bookworm-slim)を使う。
FROM node:24.21.0-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
# .npmはCI(ワークフロー側)が事前に`npm ci --cache .npm`で温めたキャッシュ。
# ArcランナーのDockerビルド環境はnpmレジストリに出られないため--offlineで使う。
COPY .npm ./.npm
RUN npm ci --cache ./.npm --prefer-offline --offline && rm -rf .npm
COPY . .
RUN npm run build

# TanStack StartのVite-nativeビルド(Nitro/Vinxiなし)はdist/server/server.jsを
# 裸のFetch APIハンドラとして出力するだけで、自力でHTTPリスナーを立てない。
# `vite preview`に同梱される`configurePreviewServer`プラグインがそのハンドラを
# srvxでラップして実際のNode HTTPサーバーとして動かす仕組みなので、実行時も
# vite本体とvite.config.tsが参照するプラグイン群(devDependencies含む)を
# node_modulesに残したまま使う。
FROM node:24.21.0-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080 \
    HOST=0.0.0.0
COPY --from=build --chown=node:node /app /app
USER node
EXPOSE 8080
CMD ["node_modules/.bin/vite", "preview", "--port", "8080", "--host", "0.0.0.0"]
