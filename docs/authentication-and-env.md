# Authentication & Environment Configuration

This document describes two things implemented in this codebase:

1. **Centralized, validated environment management** via `env.mjs` (`@t3-oss/env-nextjs` + `zod`).
2. **Authentication** (Auth.js / NextAuth v5) with OAuth providers, tenant restriction, and an approval workflow.

---

## 1. Environment management (`env.mjs`)

All environment access goes through a single validated module: [`env.mjs`](../env.mjs). Application code **never** reads `process.env` directly (the only intentional exceptions are documented below). Importing `env` validates the whole environment once, coerces values to their proper types, and gives type-safe, autocompleted access:

```ts
import { env } from "@/env.mjs"
const interval = env.METRICS_SCRAPE_INTERVAL_MS // number, already defaulted
```

Validation runs at process start (and at build, because `next.config.mjs` imports `env.mjs`). A misconfigured value fails **loudly** instead of silently falling back.

### 1.1 Parsing rules

| Helper | Meaning | Blank / unset | Invalid |
|---|---|---|---|
| `z.string().optional()` | Raw string, passed through | `undefined` | — |
| `intEnv(fallback)` | Positive integer | → `fallback` | non-numeric / 0 / negative → **validation error** |
| `boolEnv(fallback)` | Boolean | → `fallback` | — |
| `optBoolEnv` | Tri-state boolean | → `undefined` (caller derives its own default) | — |
| `csvEnv` | Comma-separated list → `string[]` | → `[]` | — |

**Boolean truthiness:** `1`, `true`, `yes`, `on` (case-insensitive) → `true`. Any other non-empty value → `false`.

**`csvEnv`:** splits on `,`, trims each entry, drops empties. `" a , ,b "` → `["a", "b"]`.

**Empty strings:** `emptyStringAsUndefined: false` is set so a bare `KEY=` is treated as blank by the helpers above (which normalize blank → default/undefined), but a plain optional string still receives `""`. Numbers/booleans/lists never see `""` because their preprocessors map blank → unset.

**`skipValidation`:** set `SKIP_ENV_VALIDATION=1` to bypass validation entirely (used for Docker image builds where env isn't present yet).

### 1.2 Variable reference

#### Shared (server + client)

| Variable | Type | Default | Meaning |
|---|---|---|---|
| `NODE_ENV` | `development \| test \| production` | `development` | Standard Node environment. |

> `NEXT_RUNTIME` is **deliberately not** in `env.mjs`. It is read as `process.env.NEXT_RUNTIME` in [`instrumentation.ts`](../instrumentation.ts) because Next.js inlines it as a compile-time literal per runtime; that inlining lets Turbopack dead-code-eliminate the Node-only dynamic imports out of the Edge bundle. Reading it through `env` would defeat that and pull `node:fs`/`node:os`/etc. into the Edge runtime.

#### LiveKit (server)

| Variable | Type | Default | Meaning |
|---|---|---|---|
| `LIVEKIT_URL` | string? | — | Server-side LiveKit URL for SDK/API calls. |
| `LIVEKIT_CLIENT_URL` | string? | — | Browser-facing signaling URL override. |
| `LIVEKIT_CLIENT_SIGNAL_PATH` | string? | `auto` (in code) | Signaling path: `auto` / `v0` / `v1`. |
| `LIVEKIT_WS_URL` | string? | — | Fallback websocket URL. |
| `LIVEKIT_API_KEY` | string? | — | LiveKit API key. |
| `LIVEKIT_API_SECRET` | string? | — | LiveKit API secret. |
| `LIVEKIT_REGION` | string? | `auto` (at call sites) | Region hint shown in the dashboard. |
| `LIVEKIT_PROMETHEUS_URL` | string? | — | LiveKit Prometheus `/metrics` endpoint. |

`isLiveKitConfigured()` is true only when `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` are all set.

#### Client (browser)

| Variable | Type | Meaning |
|---|---|---|
| `NEXT_PUBLIC_LIVEKIT_URL` | string? | Public LiveKit URL (client). |
| `NEXT_PUBLIC_LIVEKIT_REGION` | string? | Region shown in the UI (defaults to `auto` at call site). |
| `NEXT_PUBLIC_ASSET_PREFIX` | string? | Asset prefix; consumed in `next.config.mjs`. |

#### Database (server)

| Variable | Type | Default | Meaning |
|---|---|---|---|
| `DATABASE_URL` | string? | — | Postgres URL. If a `postgres(ql)://` URL → Postgres; otherwise SQLite. |
| `DATABASE_SSL` | bool? (tri-state) | `undefined` | When set, forces SSL on/off. When unset, SSL is **on** for remote hosts and **off** for `localhost`/`127.0.0.1`. |
| `DB_PATH` / `LOGS_DB_PATH` | string? | temp dir | SQLite file path for the events/calls store. |
| `METRICS_DB_PATH` | string? | temp dir | SQLite file path for the metrics time-series store. |

#### Logging / metrics (server)

| Variable | Type | Default | Meaning |
|---|---|---|---|
| `LOG_API_GETS` | bool | `false` | Persist successful `GET` API calls (errors/writes always logged). |
| `LOG_DB_EVENTS` | bool | `true` | Emit console lines for DB-backed events. Set `false` to silence. |
| `METRICS_RETENTION_MS` | int | `86400000` (24h) | How long to retain metric snapshots. |
| `METRICS_SCRAPE_INTERVAL_MS` | int | `15000` | Metrics collector scrape interval. |
| `LOGS_RETENTION_SECONDS` | int | `1209600` (14d) | Event-log retention window. |
| `CRON_SECRET` | string? | — | Bearer/`?key=` secret required by `/api/cron`. |

#### Auth (server) — see §2

| Variable | Type | Default | Meaning |
|---|---|---|---|
| `AUTH_ENABLED` | bool? (tri-state) | `undefined` | Force auth on/off. Unset → enabled iff a provider is configured. |
| `AUTH_SECRET` | string? | — | JWT signing secret. **Required whenever NextAuth runs** (`npx auth secret`). |
| `AUTH_URL` | string? | — | Canonical app URL (read by NextAuth). |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | string? | — | Google OAuth credentials. Both must be set to enable Google. |
| `AUTH_MICROSOFT_ENTRA_ID_ID` / `_SECRET` | string? | — | Azure AD (Entra) credentials. Both must be set to enable Entra. |
| `AUTH_MICROSOFT_ENTRA_ID_ISSUER` | string? | — | Entra issuer URL — controls provider-level tenant scope. |
| `AUTH_ALLOWED_TENANTS` | string[] | `[]` | Allowed tenant GUIDs / email domains. Non-empty → tenant system active. |
| `AUTH_REQUIRE_TENANT` | bool | `false` | Require a tenant. `true` → tenant system active. |
| `AUTH_TENANT_AUTO_APPROVE` | bool | `true` | Auto-approve users from allowed tenants (only when tenant system active). |
| `AUTH_AGENT_AUTO_APPROVE` | bool | `false` | Auto-approve **when no tenant restriction is configured**. |
| `AUTH_APPROVED_EMAILS` | string[] | `[]` | Explicit allow-list of emails; always approved. |

---

## 2. Authentication

Built on **Auth.js / NextAuth v5** with a JWT session strategy. Key files:

- [`auth.ts`](../auth.ts) — NextAuth instance, providers, `signIn`/`jwt`/`session` callbacks.
- [`proxy.ts`](../proxy.ts) — Edge middleware that gates routes.
- [`lib/auth-policy.ts`](../lib/auth-policy.ts) — pure policy functions (enabled?, tenant rules, approval).
- [`lib/auth-agent.ts`](../lib/auth-agent.ts) — persists the agent record and resolves its status.
- [`app/login/page.tsx`](../app/login/page.tsx) — login UI, provider buttons, error banner.

### 2.1 When is auth enabled?

```
configuredProviders() = [google?  if AUTH_GOOGLE_ID && AUTH_GOOGLE_SECRET]
                      + [entra?   if AUTH_MICROSOFT_ENTRA_ID_ID && AUTH_MICROSOFT_ENTRA_ID_SECRET]

isAuthEnabled() = AUTH_ENABLED ?? (configuredProviders().length > 0)
```

- `AUTH_ENABLED` unset → auth is **on** as soon as one provider's credential pair is present.
- `AUTH_ENABLED=false` → auth bypassed (the `signIn` callback returns `true` for everyone; middleware lets requests through).
- `AUTH_ENABLED=true` → auth on even before providers are configured.

> **`AUTH_SECRET` is required regardless of `AUTH_ENABLED`.** The `/api/auth/*` routes are always mounted, and `@auth/core` throws `MissingSecret` the moment any of them is hit (e.g. the client `SessionProvider` polling `/api/auth/session`). Always set it.

### 2.2 Middleware gate (`proxy.ts`)

For each request:

1. If auth not configured **or** the path is public → allow.
   Public paths: `/login`, `/api/auth/*`, `/api/webhooks/livekit`, `/api/webhooks/livekit-sip`, `/api/cron`.
2. In `production` with no `AUTH_SECRET` → 401/redirect with reason `config`.
3. Resolve the JWT; no agent on the token → reason `session`.
4. Agent present but `status !== "approved"` → reason `<status>` (e.g. `pending`, `suspended`).
5. Otherwise → allow.

### 2.3 Sign-in flow (`auth.ts` `signIn` callback)

```
if (!authEnabled)               return true                       // bypass
if (authRequiresSecret())       return "/login?error=config"      // prod + enabled + no secret
if (!account)                   return false
tenant = extractTenant(account, profile, user)
if (!tenantAllowed(tenant, email)) return "/login?error=tenant"
agent = upsertAgentFromOAuth(...)
if (agent.status === "suspended")  return "/login?error=suspended"
if (agent.status !== "approved")   return "/login?error=pending"
return true
```

### 2.4 Tenant extraction

| Provider | Tenant id source |
|---|---|
| `google` | `profile.hd` (hosted domain), else the email domain |
| `microsoft-entra-id` | `profile.tid` (or `tenantId`) |
| other | email domain |

### 2.5 Tenant restriction (two independent layers)

**Layer 1 — provider level (Azure only), via `AUTH_MICROSOFT_ENTRA_ID_ISSUER`:**

| Issuer | Effect |
|---|---|
| `…/<tenant-guid>/v2.0` | Single tenant — Azure itself rejects other tenants. |
| `…/organizations/v2.0` | Any work/school tenant. |
| `…/common/v2.0` | Any tenant + personal Microsoft accounts. |

**Layer 2 — application level, via `tenantAllowed()`:**

```
allowed = AUTH_ALLOWED_TENANTS (lowercased)
if allowed is empty:
    return  !AUTH_REQUIRE_TENANT  ||  Boolean(tenant.id)
        # no restriction → allow; if REQUIRE_TENANT → allow only when a tenant id was resolved
else:
    candidates = [tenant.id, tenant.name, emailDomain(email)]
    return candidates intersect allowed   # match Azure tid GUID or Google domain
```

The **tenant system is "active"** when:

```
isTenantSystemActive() = AUTH_ALLOWED_TENANTS.length > 0  ||  AUTH_REQUIRE_TENANT
```

This flag is what flips approval between the tenant rules and the plain auto-approve flag (next section).

### 2.6 Approval workflow

`shouldApproveAgent({ email, tenantAllowed })`:

```
1. email ∈ AUTH_APPROVED_EMAILS            → approve   (explicit allow-list always wins)
2. else if tenant system active            → approve iff (tenantAllowed && AUTH_TENANT_AUTO_APPROVE)
3. else (no tenant restriction)            → approve iff  AUTH_AGENT_AUTO_APPROVE
```

| Condition | Approved? |
|---|---|
| Email in `AUTH_APPROVED_EMAILS` | ✅ always |
| Tenant active, user in allowed tenant, `AUTH_TENANT_AUTO_APPROVE=true` | ✅ |
| Tenant active, user in allowed tenant, `AUTH_TENANT_AUTO_APPROVE=false` | ❌ → `pending` (manual approval) |
| Tenant active, user **not** in allowed tenant | ❌ blocked earlier with `error=tenant` |
| No tenant restriction, `AUTH_AGENT_AUTO_APPROVE=true` | ✅ |
| No tenant restriction, `AUTH_AGENT_AUTO_APPROVE=false` | ❌ → `pending` |

> **Key gotcha:** `AUTH_TENANT_AUTO_APPROVE` only matters when the tenant system is active; `AUTH_AGENT_AUTO_APPROVE` only matters when it is **not**. Setting `AUTH_TENANT_AUTO_APPROVE=true` with no `AUTH_ALLOWED_TENANTS`/`AUTH_REQUIRE_TENANT` does nothing — approval falls through to `AUTH_AGENT_AUTO_APPROVE` (default `false`), so users land on `pending`.

### 2.7 Agent persistence (`upsertAgentFromOAuth`)

- **New agent:** created with `status = approved ? "approved" : "pending"`, `role = "agent"`, `liveKitIdentity = "agent-<uuid>"`.
- **Existing agent:** profile fields refreshed; `status` transitions only `pending → approved` (when now approved). `suspended` and `approved` are left as-is. So fixing the env config and re-logging in auto-promotes a stuck `pending` user.

### 2.8 Error reasons (`/login?error=…`)

| Reason | Cause |
|---|---|
| `config` | Production + auth enabled + missing `AUTH_SECRET`. |
| `tenant` | Tenant not in the allowed list. |
| `suspended` | Agent account suspended. |
| `pending` | Agent awaiting approval. |
| `session` | (middleware) no valid session token. |

The login page shows these both as a toast **and** a persistent inline banner (`role="alert"`), so the reason stays visible on the page.

---

## 3. Setup recipes

### 3.1 No tenant restriction, auto-approve everyone

```bash
AUTH_ENABLED=true
AUTH_SECRET=<npx auth secret>
AUTH_URL=http://localhost:3000
AUTH_GOOGLE_ID=...
AUTH_GOOGLE_SECRET=...
AUTH_AGENT_AUTO_APPROVE=true
# leave AUTH_ALLOWED_TENANTS and AUTH_REQUIRE_TENANT unset
```

### 3.2 Restrict to a single Azure tenant, auto-approve that tenant

```bash
AUTH_ENABLED=true
AUTH_SECRET=<npx auth secret>
AUTH_URL=http://localhost:3000
AUTH_MICROSOFT_ENTRA_ID_ID=...
AUTH_MICROSOFT_ENTRA_ID_SECRET=...
AUTH_MICROSOFT_ENTRA_ID_ISSUER=https://login.microsoftonline.com/<TENANT_GUID>/v2.0
AUTH_ALLOWED_TENANTS=<TENANT_GUID>        # same full GUID; matched against the tid claim
AUTH_REQUIRE_TENANT=true
AUTH_TENANT_AUTO_APPROVE=true
```

### 3.3 Restrict to a Google Workspace domain

```bash
AUTH_GOOGLE_ID=...
AUTH_GOOGLE_SECRET=...
AUTH_ALLOWED_TENANTS=yourcompany.com      # matched against hd / email domain
AUTH_REQUIRE_TENANT=true
AUTH_TENANT_AUTO_APPROVE=true
```

### OAuth redirect URIs to register

- Google: `http://localhost:3000/api/auth/callback/google`
- Azure (Entra): `http://localhost:3000/api/auth/callback/microsoft-entra-id`

> `.env.local` is read only at server boot — **restart `bun run dev`** after editing it.
