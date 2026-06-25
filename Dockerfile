# syntax=docker/dockerfile:1

# All stages are Alpine/musl so the native modules (sqlite3, sharp) built during
# install load unchanged at build & runtime. libc6-compat covers the few prebuilt
# binaries that expect a glibc-style loader.

# Dependencies install on Bun (fast). Bun's Alpine image keeps the musl ABI.
FROM oven/bun:1-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
# Lockfile + manifest first for layer caching. `trustedDependencies` in
# package.json lets Bun run the native build scripts (sqlite3, sharp).
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Build runs on Node: `next` is a Node CLI and the build evaluates modules that
# use node:sqlite (not available in Bun). Reuses the Bun-installed node_modules.
FROM node:22-alpine AS builder
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Next.js collects completely anonymous telemetry data about general usage.
# Learn more here: https://nextjs.org/telemetry
ENV NEXT_TELEMETRY_DISABLED=1
ENV SKIP_ENV_VALIDATION=1

RUN ./node_modules/.bin/next build

# Production image, copy all the files and run next on Node.
FROM node:22-alpine AS runner
RUN apk add --no-cache libc6-compat
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

RUN mkdir -p /data && chown nextjs:nodejs /data
ENV METRICS_DB_PATH=/data/metrics.db
ENV DB_PATH=/data/app.db
ENV LOGS_DB_PATH=/data/app.db
VOLUME ["/data"]

USER nextjs

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
