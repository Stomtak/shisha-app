# syntax=docker/dockerfile:1

FROM --platform=$BUILDPLATFORM node:22-alpine AS builder
WORKDIR /app

COPY package.json ./
RUN npm install --no-audit --no-fund

COPY index.html tsconfig.json vite.config.ts ./
COPY public ./public
COPY src ./src

RUN npm run typecheck && npm test && npm run build

# Minimal static Rust HTTP server on scratch (~3 MB image, ~2 MB RAM, 0% idle CPU)
FROM joseluisq/static-web-server:2-scratch

ENV SERVER_PORT=8080 \
    SERVER_ROOT=/public \
    SERVER_PAGE_FALLBACK=/public/index.html \
    SERVER_COMPRESSION=true \
    SERVER_COMPRESSION_STATIC=true \
    SERVER_HEALTH=true \
    SERVER_CONTROL_HEADERS=true \
    SERVER_LOG_LEVEL=warn \
    SERVER_THREADS_MULTIPLIER=1 \
    SERVER_MAX_BLOCKING_THREADS=4

COPY --from=builder /app/dist /public

EXPOSE 8080
