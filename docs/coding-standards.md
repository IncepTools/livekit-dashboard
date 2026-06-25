# Coding Standards & Structure

Conventions for contributing to the LiveKit Dashboard. The goal is a codebase that reads consistently and keeps server secrets, data access, and UI cleanly separated. See [Development](development.md) for setup and step-by-step "add a feature" recipes; this doc is the *why* and the rules.

## Stack baseline

- **Next.js 16 App Router**, **React 19**, **TypeScript 5.7+** (`strict: true`, `moduleResolution: bundler`).
- **Tailwind v4** + **shadcn/ui** (`new-york` style).
- **Sequelize** for the logs/calls store (SQLite or PostgreSQL); `node:sqlite` for the metrics time-series.
- Path alias **`@/*` → project root** (not `src/`). Always import via `@/…`, never long relative `../../..` chains.

## Layering (one-way dependencies)

```
app/(app)/<page>/        UI — client components, page-local partials
        │  fetch()
        ▼
app/api/<route>/route.ts thin HTTP handlers — parse, call repo/lib, return JSON
        │
        ▼
lib/db/repo.ts           data access (Sequelize) — the ONLY place models are queried
lib/call-*.ts            domain logic (lifecycle, normalization, reconciliation, formatting)
lib/livekit-server.ts    LiveKit SDK clients (server-only)
        │
        ▼
lib/db/models/*          Sequelize models / schema
```

Rules:

- **API routes are thin.** Parse the request, call `repo`/`lib`, shape the response. No SQL, no business rules inline. Every route sets `export const runtime = "nodejs"` and `export const dynamic = "force-dynamic"`.
- **The LiveKit SDK and DB are server-only.** Never import `lib/livekit-server.ts`, `lib/db/*`, or secrets into a client component. The browser talks to the app's own `/api/*` routes.
- **All model queries go through `lib/db/repo.ts`.** Pages and routes call repo functions; they don't `import { Call }` and query directly.
- **Domain logic lives in `lib/call-*.ts`**, not in routes or components:
  - `call-crm.ts` — normalize arbitrary payloads → call schema (`normalizeCallWebhook`).
  - `call-lifecycle.ts` — terminal-status derivation, `drainCallRoom`, cleanup thresholds.
  - `call-sync.ts` — `reconcileCalls` (polling reconciliation + idle-room cleanup).
  - `call-format.ts` — shared status options/styles + formatting for the UI.

## Page structure — `partials/`

Pages with non-trivial UI keep their components **next to the route**, not in `components/`:

```
app/(app)/dialer/
  page.tsx                # server entry — renders the view
  dialer.types.ts         # page-local types/interfaces
  dialer.constants.ts     # page-local constants
  dialer.utils.ts         # page-local pure helpers
  partials/
    dialer-view.tsx       # the client view + child components
    call-console.tsx
    live-calls.tsx
    ...
```

- `components/` holds only **cross-cutting** UI: `ui/` (shadcn primitives), `shell/` (AppShell, SidebarNav, Topbar, CommandPalette), `shared/` (e.g. `LiveKitCallSession`, `StatsCard`).
- Co-locate `*.types.ts` / `*.constants.ts` / `*.utils.ts` with the page that owns them.

## TypeScript & style

- `strict` is on. **Avoid `any`** (`@typescript-eslint/no-explicit-any` is a warning — don't add new ones); prefer `unknown` + narrowing.
- Type the public shape of repo functions and component props; internal helpers can infer.
- Prefer small pure helpers; keep side effects (DB, SDK, fetch) at the edges.
- Match existing quote style, import ordering, and naming. Don't reformat unrelated lines.
- `next.config.mjs` sets `ignoreBuildErrors: true` so a stray type error won't block a build — **do not rely on it**. Keep `bun run typecheck` clean.

## Domain conventions (call data)

These encode correctness rules learned from real bugs — follow them when touching the webhook/call path:

- **Call status is a fixed enum** defined in `lib/db/models/call.ts` (`CallStatus`). When adding a status, update it in *all* of: the model, `TERMINAL_CALL_STATUSES`/`OPEN_CALL_STATUSES` in `call-lifecycle.ts`, `STATUS_OPTIONS`/`statusStyles` in `call-format.ts`, and the dialer's `TERMINAL` list. Don't hardcode status lists ad hoc.
- **Never infer call status from a transport event name.** LiveKit `participant_joined`/`participant_left`/`room_finished` describe plumbing, not outcome. Use `terminalStatusForDisconnect()` for outcome; pass `{ inferStatusFromEvent: false }` to `normalizeCallWebhook` for transport webhooks.
- **Identity columns are sticky.** Empty/`null` incoming values must not overwrite a captured `sipCallId`/`trunkId`/`fromNumber`/`toNumber`/`participantId`/`participantIdentity`/`region`/`room` (handled by `dropEmptyStickyFields`). Add new identity-like columns to that list.
- **Cleanup thresholds are centralized** in `call-lifecycle.ts` (`RING_TIMEOUT_MS`, `AGENT_ALONE_GRACE_MS`, `EMPTY_ROOM_GRACE_MS`). Don't sprinkle magic numbers.
- **Denormalized rollups** (`Call.costTotal`, customer stats) are recomputed on write — keep them in sync when you change cost/aggregation logic.

## i18n

- 10 locale dictionaries in `lib/i18n/messages/locales/`. **`en.json` is the source of truth** — `t()` falls back en → raw key, so adding a key to `en.json` alone is enough to ship.
- No hardcoded user-facing strings in components; use `const { t } = useI18n()` and a `nav.*`/`<domain>.*` key.

## Data fetching in the UI

- The dashboard polls its own `/api/*` routes on intervals (rooms 4s, participants 3s, egress 5s, dialer live-calls 4s) — there are no UI WebSockets. Live call **audio** uses the LiveKit client via `LiveKitCallSession`.
- Always clear intervals on unmount; guard against setting state after unmount.

## Errors & logging

- Return JSON errors as `{ error: "message" }` with an appropriate status (400 bad input/not configured, 401 bad webhook signature, 404 not found, 500 server). Mirror existing routes.
- Server-side events/logs go through `recordEvent`/`logServerEvent` (persisted), not `console.log` in committed code.

## Verifying & committing

```sh
bun run build       # production build must pass
bun run typecheck   # keep clean (don't lean on ignoreBuildErrors)
bun run lint        # eslint
```

- **Conventional Commits** (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`, …) — they drive release-please and the changelog. Use `feat!:`/`BREAKING CHANGE:` for breaking changes.
- Update docs in the same PR when you change behavior or APIs (see [CONTRIBUTING](../CONTRIBUTING.md)).
