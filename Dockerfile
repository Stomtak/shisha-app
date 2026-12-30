# syntax=docker/dockerfile:1

FROM --platform=$BUILDPLATFORM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund --ignore-scripts

COPY index.html tsconfig.json vite.config.ts CHANGELOG.md ./
COPY public ./public
COPY src ./src

RUN npm run typecheck && npm test && npm run build

# Minimal static Rust HTTP server on scratch (~3 MB image, ~2 MB RAM, 0% idle CPU)
FROM joseluisq/static-web-server:2

ENV SERVER_PORT=8080 \
    SERVER_ROOT=/public \
    SERVER_PAGE_FALLBACK=/public/index.html \
    SERVER_CONFIG_FILE=/etc/sws.toml \
    SERVER_COMPRESSION=false \
    SERVER_COMPRESSION_STATIC=false \
    SERVER_HEALTH=true \
    SERVER_CONTROL_HEADERS=false \
    SERVER_LOG_LEVEL=warn \
    SERVER_THREADS_MULTIPLIER=1 \
    SERVER_MAX_BLOCKING_THREADS=4

COPY sws.toml /etc/sws.toml
COPY --from=builder /app/dist /public

EXPOSE 8080
