# syntax=docker/dockerfile:1

FROM node:24.21.0-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.30.5-trixie@sha256:53c6bbc86cfc6e097c520aa2009b4eec8bf51457ca5410e742f90fb03168fe4a
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
