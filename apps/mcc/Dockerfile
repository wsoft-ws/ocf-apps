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

FROM nginxinc/nginx-unprivileged:1.31.6-trixie@sha256:929e1d5e610e8aa89a1715ba44dce5edb4d42c172a208c171233292f472560c5
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
