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

FROM nginxinc/nginx-unprivileged:1.30.5-trixie@sha256:53c6bbc86cfc6e097c520aa2009b4eec8bf51457ca5410e742f90fb03168fe4a
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
