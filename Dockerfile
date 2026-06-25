# syntax=docker/dockerfile:1

# Dependencies install on Bun (fast). The oven/bun base is Debian/glibc, so the
# native modules built here (sqlite3, sharp) match the glibc runtime below.
# `trustedDependencies` in package.json lets Bun run their native build scripts.
FROM oven/bun:1 AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Build runs on Node: `next` is a Node CLI and the build evaluates modules that
# use node:sqlite (not available in Bun). Reuses the Bun-installed node_modules.
FROM node:22-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Next.js collects completely anonymous telemetry data about general usage.
# Learn more here: https://nextjs.org/telemetry
ENV NEXT_TELEMETRY_DISABLED=1
ENV SKIP_ENV_VALIDATION=1

RUN ./node_modules/.bin/next build

# Runtime stays on Node: the Next standalone server is a Node target and the
# metrics DB uses node:sqlite. node:22-slim is glibc, so the native modules
# compiled in the Bun (Debian/glibc) deps stage load unchanged.
FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 --ingroup nodejs nextjs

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
