# AGENTS.md — LiveKit Dashboard

Single-page Next.js 16 App Router dashboard (`livekit-nextjs-starter`). Not a monorepo.

## Quick start

```sh
bun install          # install deps
bun run dev              # next dev (http://localhost:3000)
bun run build            # next build
bun run lint             # eslint . (no custom config; falls back to Next.js defaults)
```

## Project structure

```
app/                   # Next.js App Router pages
  (app)/               # Route group — pages behind the app shell (sidebar + topbar)
    dashboard/         #   Business group:
    dialer/            #     agent softphone; UI in partials/ (+ *.types/constants/utils.ts)
    calls/  calls/[id] #     Calls CRM list + detail
    customers/         #     per-customer rollups
    rooms/  rooms/[id] #   System group:
    users/             #     participants across rooms
    join/              #     manual room join
    tokens/ monitoring/ logs/ settings/
  login/               # Dummy login page (no real auth)
  api/
    config/            # GET — LiveKit connection status
    rooms/  rooms/[name]/   # rooms + participants/kick
    tokens/            # POST — mint access token (JWT)
    calls/  calls/[id]/(hangup|events)/ analytics/ # list/place, detail/patch, hangup, events, volume
    customers/  users/ # CRM rollups, participants
    egress/  trunks/  dispatch-rules/    # recording + SIP
    metrics/ monitoring/[...]/ events/ cron/ # observability + scheduled jobs
    webhooks/livekit/  webhooks/livekit-sip/  # signature-verified + flexible SIP
components/
  ui/                  # shadcn/ui primitives (new-york style)
  shell/               # AppShell, SidebarNav, Topbar, CommandPalette
  shared/              # LiveKitCallSession, StatsCard, MetricChart, StatusBadge
  (dialer/calls/etc. views live in their page's app/(app)/<route>/partials/)
hooks/                 # useRooms, useParticipants, useEgress, useConfig
lib/
  livekit-server.ts    # RoomService, Egress, SIP, WebhookReceiver, AccessToken clients
  db/                  # Sequelize: sequelize.ts, models/* (Call, Customer, ...), repo.ts
  call-crm.ts          # normalizeCallWebhook() — payload -> call schema
  call-lifecycle.ts    # terminal-status logic, drainCallRoom(), cleanup thresholds
  call-sync.ts         # reconcileCalls() — polling reconciliation + idle-room cleanup
  call-format.ts       # status options/styles + duration formatting
  metrics-db.ts        # node:sqlite metrics time-series
  i18n/                # provider + 10 locale JSON dictionaries (en = source of truth)
  utils.ts             # cn(), formatDuration(), formatBytes()
livekit-server/
  docker-compose.yaml  # LiveKit + Redis + SIP for local dev
```

## Key env vars (copy `.env.example` → `.env.local`)

```
LIVEKIT_URL=http://localhost:7880
LIVEKIT_API_KEY=devkey
LIVEKIT_API_SECRET=secret
LIVEKIT_REGION=auto
# Optional: DATABASE_URL=postgres://...  (else SQLite at DB_PATH/LOGS_DB_PATH)
# Optional: LIVEKIT_PROMETHEUS_URL=http://localhost:6789/metrics  (host metrics)
# Optional: CRON_SECRET=...  (authorize POST /api/cron)
```

## Architecture facts

- **Server-side SDK**: It calls the LiveKit Server SDK from server-side API routes (not the client). All API routes use `runtime: "nodejs"` and `dynamic: "force-dynamic"`.
- **No real auth**: Login page simulates sign-in with a setTimeout. No session, no middleware. Any credentials work.
- **Polling, no WebSockets in the dashboard UI**: hooks poll on fixed intervals (rooms 4s, egress 5s, participants 3s, dialer live-calls 4s). The dialer's live audio uses the LiveKit client (`LiveKitCallSession`).
- **Persistence is Sequelize**: webhook events + calls live in `app.db` (SQLite via `sqlite3`) or PostgreSQL when `DATABASE_URL` is set. Metrics use the built-in `node:sqlite` (`metrics-db.ts`). There is no in-memory webhook store anymore.
- **Call lifecycle**: statuses are `created|ringing|active|completed|failed|no_answer|busy|canceled|dropped`. The LiveKit webhook does NOT infer status from the event name (`normalizeCallWebhook(..., {inferStatusFromEvent:false})`); outcome comes from `terminalStatusForDisconnect()`. Identity columns (sipCallId/trunkId/from/to/...) are sticky — empty incoming values never overwrite. `reconcileCalls()` also prunes idle rooms (agent-alone >30s → dropped, empty >60s → deleted).
- **TypeScript errors ignored at build time**: `next.config.mjs` sets `ignoreBuildErrors: true`. Still run `bun run typecheck` — keep it clean.
- **No tests exist** in this repo.
- **shadcn/ui**: Uses `new-york` style. Add new primitives via `bunx shadcn@latest add <component>`. Components use `@/components/ui/`, utils from `@/lib/utils.ts` (`cn` function).
- **Tailwind v4**: CSS uses `@import "tailwindcss"` and `@import "tw-animate-css"` (NOT `@tailwind` directives). Theme variables via `@theme inline {}`. PostCSS plugin is `@tailwindcss/postcss`.
- **i18n**: 10 locales under `lib/i18n/messages/locales/`; `en.json` is the source of truth (`t()` falls back en → key). Locale persisted in `localStorage` key `"locale"`. Use `useI18n()` for `t()`, `locale`, `dir`.
- **Dark mode by default**: `defaultTheme="dark"` in `ThemeProvider`. Light mode possible via toggle.
- **Path alias**: `@/*` maps to project root (not `src/`).

## Local LiveKit

```sh
cd livekit-server && docker compose up
```

Starts LiveKit in dev mode on `:7880` with Redis on `:6379`. Matches the default `.env.local` credentials.
