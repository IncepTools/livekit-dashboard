# Architecture Documentation

## System Design

The LiveKit Dashboard is a **single-page Next.js application** that acts as an admin console for a self-hosted LiveKit server. It follows a client-server architecture within a single Next.js codebase:

```
┌─────────────────────────────────────────────────────────────────┐
│                          Browser                                 │
│                                                                   │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │                    React Components                        │  │
│  │                                                             │  │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐   │  │
│  │  │  AppShell   │  │  Page Views │  │  UI Components  │   │  │
│  │  │ (layout)    │  │ (dashboard, │  │  (shadcn/ui)    │   │  │
│  │  │             │  │  rooms, etc)│  │                 │   │  │
│  │  └──────┬──────┘  └──────┬──────┘  └────────┬────────┘   │  │
│  │         │                │                   │            │  │
│  │  ┌──────┴────────────────┴───────────────────┴────────┐   │  │
│  │  │              Custom React Hooks                     │   │  │
│  │  │   useRooms() · useParticipants() · useEgress()      │   │  │
│  │  │   useConfig() · use-toast() · use-mobile()          │   │  │
│  │  └──────────────────────┬─────────────────────────────┘   │  │
│  └─────────────────────────┼─────────────────────────────────┘  │
│                            │ fetch() to /api/*                  │
└────────────────────────────┼─────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Next.js Server (Node.js)                      │
│                                                                   │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │                   API Routes (/api/*)                      │  │
│  │                                                             │  │
│  │  /api/config     — Connection status                       │  │
│  │  /api/rooms      — List/create rooms                       │  │
│  │  /api/rooms/:id  — Participants, delete room/participant   │  │
│  │  /api/tokens     — Generate JWT access tokens              │  │
│  │  /api/egress     — List/start/stop recordings              │  │
│  │  /api/events     — Webhook event history                   │  │
│  │  /api/monitoring/* — System and call metrics               │  │
│  │  /api/calls/analytics — Call volume charts                 │  │
│  │  /api/webhooks/* — Receive LiveKit webhooks                │  │
│  │                                                             │  │
│  └──────────────────────┬────────────────────────────────────┘  │
│                         │                                        │
│  ┌──────────────────────┴────────────────────────────────────┐  │
│  │              lib/livekit-server.ts                         │  │
│  │                                                             │  │
│  │  • RoomServiceClient (singleton)                           │  │
│  │  • EgressClient (singleton)                                │  │
│  │  • WebhookReceiver (singleton)                             │  │
│  │  • createAccessToken()                                     │  │
│  │  • getLiveKitConfig() / isLiveKitConfigured()              │  │
│  │                                                             │  │
│  └──────────────────────┬────────────────────────────────────┘  │
│                         │                                        │
│  ┌──────────────────────┴────────────────────────────────────┐  │
│  │              lib/db/ (Sequelize)                           │  │
│  │                                                             │  │
│  │  • SQLite (sqlite3) or PostgreSQL via DATABASE_URL         │  │
│  │  • models: Call, Customer, WebhookEvent, ...               │  │
│  │  • repo.ts: recordEvent() / listEvents() / call upserts    │  │
│  │                                                             │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                   │
└─────────────────────────┬─────────────────────────────────────────┘
                          │ LiveKit Server SDK (HTTP/gRPC)
                          ▼
┌─────────────────────────────────────────────────────────────────┐
│                    LiveKit Server (:7880)                        │
│                                                                   │
│  • Room management                                               │
│  • Participant management                                        │
│  • WebRTC SFU (Selective Forwarding Unit)                        │
│  • Egress (recording/streaming)                                  │
│  • Webhook event dispatch                                        │
│                                                                   │
└─────────────────────────┬─────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Redis (:6379)                               │
│                                                                   │
│  • Message bus for LiveKit cluster                               │
│  • State synchronization across nodes                            │
│                                                                   │
└─────────────────────────────────────────────────────────────────┘
```

## Directory Structure

### `app/` — Next.js App Router

The `app/` directory contains all pages and API routes using Next.js 16's App Router.

| Path | Purpose |
|------|---------|
| `app/layout.tsx` | Root layout with ThemeProvider, I18nProvider, Toaster, and Analytics |
| `app/page.tsx` | Root page (redirects to login or dashboard) |
| `app/login/page.tsx` | Login page — OAuth providers (or demo fallback when auth is off) |
| `app/(app)/layout.tsx` | App shell layout (sidebar + topbar wrapper) |
| `app/(app)/dashboard/` | Main overview dashboard |
| `app/(app)/dialer/` | Agent softphone (dialpad, live/incoming calls, join, wrap-up); UI in `partials/` |
| `app/(app)/calls/` | Calls CRM (list + `[id]` detail) |
| `app/(app)/customers/` | Per-customer rollups |
| `app/(app)/rooms/` | Room listing and detail pages |
| `app/(app)/users/` | Participants view |
| `app/(app)/join/` | Manual room join |
| `app/(app)/tokens/` | Token generator page |
| `app/(app)/monitoring/` | System monitoring pages (`livekit`, `calls`, `agents`, `system`, etc.) |
| `app/(app)/logs/` | Server logs page |
| `app/(app)/settings/` | Settings page |
| `app/api/` | All server-side API routes (Node.js runtime) |

**Why the `(app)` route group?** Pages inside `(app)/` share a common layout with sidebar navigation and topbar. The parentheses make `(app)` a route group — it doesn't appear in the URL path. The sidebar groups these routes into two audiences: **Business** (dashboard, dialer, calls, customers) and **System** (trunks, rooms, participants, tokens, monitoring, logs, settings).

**Page-local `partials/`.** Pages with substantial UI keep their view components in a local `partials/` folder (e.g. `app/(app)/dialer/partials/`) plus `*.types.ts` / `*.constants.ts` / `*.utils.ts` siblings, rather than under `components/`.

### `components/` — React Components

| Directory | Purpose |
|-----------|---------|
| `components/ui/` | shadcn/ui primitive components (Button, Input, Dialog, etc.) |
| `components/shell/` | App layout: AppShell, SidebarNav, Topbar, CommandPalette |
| `components/dashboard/` | Dashboard-specific: DashboardView, StatsCard, MetricChart, StatusBadge |
| `components/rooms/` | Room-specific: RoomsView, RoomDetailView |
| `components/users/` | Participants view component |
| `components/tokens/` | Token generator view |
| `components/monitoring/` | Monitoring metrics view |
| `components/logs/` | Log viewer component |
| `components/settings/` | Settings form component |
| `components/error-boundary.tsx` | React error boundary wrapper |

### `hooks/` — Custom React Hooks

| Hook | Purpose | Polling Interval |
|------|---------|------------------|
| `useRooms()` | Fetches room list from `/api/rooms` | 4 seconds |
| `useParticipants(roomName)` | Fetches participants from `/api/rooms/:name` | 3 seconds |
| `useEgress()` | Fetches egress sessions from `/api/egress` | 5 seconds |
| `useConfig()` | Fetches connection config from `/api/config` | On mount |
| `use-toast()` | Toast notification management | N/A |
| `use-mobile()` | Detects mobile viewport | On resize |

### `lib/` — Shared Utilities

| File | Purpose |
|------|---------|
| `lib/livekit-server.ts` | LiveKit Server SDK clients (RoomService, Egress, SIP, WebhookReceiver, AccessToken) |
| `lib/db/` | Sequelize setup (`sequelize.ts`), models (`models/*` — Call, Customer, CallMessage, CallRecording, WebhookEvent), and the data-access layer (`repo.ts`) |
| `lib/call-crm.ts` | `normalizeCallWebhook()` — maps arbitrary webhook/CRM payloads into the call schema |
| `lib/call-lifecycle.ts` | Terminal-status derivation, `drainCallRoom()`, and idle-cleanup thresholds |
| `lib/call-sync.ts` | `reconcileCalls()` — webhook-free reconciliation + idle-room cleanup from polling |
| `lib/call-format.ts` | Status options/styles and duration formatting shared by the UI |
| `lib/i18n/` | Internationalization provider + 10 locale JSON dictionaries (en is source of truth) |
| `lib/utils.ts` | Utility functions: `cn()`, `formatDuration()`, `formatBytes()` |

### `livekit-server/` — Docker Compose

Contains `docker-compose.yaml` for running a local LiveKit server with Redis and SIP gateway.

## Data Flow

### 1. Room Listing Flow

```
User opens /rooms
       │
       ▼
RoomsView component mounts
       │
       ▼
useRooms() hook executes
       │
       ▼
fetch('/api/rooms')
       │
       ▼
API route: GET /api/rooms
       │
       ├── isLiveKitConfigured() check
       │
       └── getRoomService().listRooms()
              │
              ▼
         LiveKit Server SDK
              │
              ▼
         LiveKit Server (:7880)
              │
              ▼
         Returns room list
              │
              ▼
         Maps SDK response to Room[] type
              │
              ▼
         NextResponse.json({ rooms })
              │
              ▼
useRooms() receives response
       │
       ▼
setRooms(data.rooms)
       │
       ▼
RoomsView re-renders with room data
```

### 2. Token Generation Flow

```
User fills token form on /tokens
       │
       ▼
TokensView submits form
       │
       ▼
fetch('/api/tokens', { method: 'POST', body: grants })
       │
       ▼
API route: POST /api/tokens
       │
       ├── isLiveKitConfigured() check
       │
       └── createAccessToken(grants)
              │
              ├── new AccessToken(apiKey, apiSecret, { identity, ttl })
              │
              ├── at.addGrant({ roomJoin: true, room, canPublish, canSubscribe, ... })
              │
              └── at.toJwt()
                     │
                     ▼
                Returns JWT string
                     │
                     ▼
NextResponse.json({ token, url, identity, expiresIn })
                     │
                     ▼
TokensView displays token to user
```

### 3. Webhook Reception Flow

```
LiveKit Server detects event (room created, participant joined, etc.)
       │
       ▼
POST to configured webhook URL: /api/webhooks/livekit
       │
       ├── Headers: Content-Type: application/webhook+json
       │           Authorization: <signed JWT>
       │
       ▼
API route: POST /api/webhooks/livekit
       │
       ├── getWebhookReceiver().receive(body, auth)
       │      │
       │      └── Validates JWT signature against API key/secret
       │
       ├── recordEvent({ id, event, room, participant, raw })
       │      │
       │      └── Persists to webhook_events (SQLite / Postgres via Sequelize)
       │
       └── NextResponse.json({ ok: true })
              │
              ▼
User views events on /logs via GET /api/events
```

### 4. Call Lifecycle & Reconciliation Flow

A call has two legs — the **SIP** participant (the phone caller/callee) and the **agent** (a browser participant). Both flow into a single `calls` row.

```
Outbound: POST /api/calls → CreateSIPParticipant → row {status: ringing}
Inbound:  SIP dispatch → participant_joined(SIP) → row {status: ringing}
                                   │
   participant_joined(SIP, outbound) / participant_joined(agent) → answeredAt, status: active
                                   │
   participant_left / room_finished → terminalStatusForDisconnect()
                                   │
   answered      → completed
   SIP unanswered→ no_answer       (caller/callee gave up)
   agent unanswered→ dropped       (agent went live before the customer)
                                   │
                            drainCallRoom() — removes participants, deletes room
```

Two correctness rules live in this path:

- **Status is never inferred from the transport event name.** `normalizeCallWebhook(..., { inferStatusFromEvent: false })` is used for LiveKit webhooks, so `participant_left` is not read as "completed". The real outcome comes from `terminalStatusForDisconnect()` using `answeredAt`/`currentStatus`/participant kind. (The semantic `/api/webhooks/livekit-sip` endpoint keeps event-based inference.)
- **Identity columns are sticky.** `mergeCallData`/`upsertCall` drop empty incoming values for `sipCallId`/`trunkId`/`fromNumber`/`toNumber`/`participantId`/`participantIdentity`/`region`/`room`, so an attribute-less follow-up event cannot wipe `from → to`/trunk captured earlier.

**`reconcileCalls()` (`lib/call-sync.ts`)** is the webhook-free fallback and the idle-room janitor. Triggered from the metrics scrape and `POST /api/cron`, it polls live LiveKit rooms and:

- upserts SIP-participant detail onto the matching call row;
- closes calls no longer present (active → `completed`; ringing past 90s → `no_answer`);
- **prunes wasted rooms**: an agent left alone with no SIP/customer for > **30s** → call marked `dropped` (`no_customer`) and room drained; any room empty for > **60s** → deleted. Thresholds are `AGENT_ALONE_GRACE_MS` / `EMPTY_ROOM_GRACE_MS` / `RING_TIMEOUT_MS` in `lib/call-lifecycle.ts`.

How an AI agent pushes conversation, AI cost, transcripts, and recordings onto a call is documented in [Agent & Call-Data Integration](agent-integration.md); the rules above are summarized for contributors in [Coding Standards](coding-standards.md).

## Key Design Decisions

### Singleton Pattern for SDK Clients

**Decision:** SDK clients (RoomServiceClient, EgressClient, WebhookReceiver) are created as lazy singletons.

```typescript
let roomServiceInstance: RoomServiceClient | null = null

export function getRoomService(): RoomServiceClient {
  if (roomServiceInstance) return roomServiceInstance
  // ... create and cache
}
```

**Why:**
- SDK clients are expensive to create (establish connections, parse config)
- Serverless environments may reuse containers across requests
- Singletons ensure one client per process lifetime

**Trade-off:** In a multi-tenant scenario, you'd need per-tenant clients instead.

### AbortController for Polling

**Decision:** Each polling hook uses `AbortController` to cancel stale requests.

```typescript
const abortRef = useRef<AbortController | null>(null)

const fetchRooms = useCallback(async () => {
  abortRef.current?.abort()        // Cancel previous request
  abortRef.current = new AbortController()
  const signal = abortRef.current.signal
  const res = await fetch('/api/rooms', { signal })
  // ...
}, [])
```

**Why:**
- Prevents race conditions when polling intervals overlap
- Avoids memory leaks from abandoned fetch promises
- Ensures UI always shows the most recent data

### Force-Dynamic API Routes

**Decision:** All API routes set `dynamic = "force-dynamic"` and `runtime = "nodejs"`.

```typescript
export const dynamic = "force-dynamic"
export const runtime = "nodejs"
```

**Why:**
- `force-dynamic` prevents Next.js from statically optimizing these routes (they must run on each request)
- `nodejs` ensures the route runs on Node.js (not Edge runtime), required for the LiveKit SDK
- These routes make external HTTP calls and must never be cached

### BigInt to Number Conversion

**Decision:** API routes convert `bigint` timestamps from the SDK to JavaScript `number`.

```typescript
function bigintToNumber(v: bigint | number | undefined): number {
  if (typeof v === "bigint") return Number(v)
  return v ?? 0
}
```

**Why:** The LiveKit Server SDK returns timestamps as `bigint` (to handle nanosecond precision), but `JSON.stringify` cannot serialize `bigint`. Converting to `number` is safe for second/millisecond precision.

## Module Dependencies

```
app/(app)/* pages
    │
    ├── components/shell/* (layout)
    ├── components/*/views (feature components)
    │       │
    │       ├── components/ui/* (primitives)
    │       └── hooks/* (data fetching)
    │               │
    │               └── app/api/* (HTTP endpoints)
    │                       │
    │                       └── lib/livekit-server.ts (SDK clients)
    │                               │
    │                               └── livekit-server-sdk (npm package)
    │
    └── lib/i18n/ (translations)

app/api/* routes
    │
    ├── lib/livekit-server.ts   (SDK clients)
    ├── lib/db/repo.ts          (Sequelize data access)
    └── lib/call-*.ts           (lifecycle, normalization, reconciliation)
```

## Extension Points

### Authentication

Real OAuth (Auth.js / NextAuth v5) is **implemented** — Google & Microsoft Entra ID, with tenant restriction and an approval workflow. Auth is off until a provider is configured, in which case `/login` falls back to the demo portal. Key files: `auth.ts`, `proxy.ts` (Edge middleware gate), `lib/auth-policy.ts`, `lib/auth-agent.ts`. See [docs/authentication-and-env.md](authentication-and-env.md) for the full flow and conditions.

### Extending the Call/Event Schema

Persistence already exists via Sequelize (`lib/db/`) — SQLite by default, PostgreSQL when `DATABASE_URL` is set. To add fields or tables:
1. Add the column/model in `lib/db/models/*` (Sequelize syncs the schema).
2. Map incoming webhook/CRM payloads to it in `lib/call-crm.ts` (`normalizeCallWebhook`).
3. Expose it through `lib/db/repo.ts` and the relevant `app/api/*` route.

For a new external call/CRM provider, post to `POST /api/webhooks/livekit-sip` — its flexible normalizer accepts arbitrary JSON shapes.

### Adding Real-Time Updates via WebSockets

Replace polling hooks with:
1. A WebSocket connection to the LiveKit server
2. Server-sent events (SSE) from a new `/api/stream` endpoint
3. LiveKit's own real-time events API

The hook interfaces (`UseRoomsReturn`, `UseParticipantsReturn`) can remain the same — only the internal implementation changes.

### Adding Multi-Region Support

The `LIVEKIT_REGION` env var is already passed through to room data. To support multiple regions:
1. Store multiple LiveKit configurations
2. Route API calls based on region parameter
3. Update the UI to filter/group by region
