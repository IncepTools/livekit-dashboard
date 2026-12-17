<div align="center">

<img src="https://raw.githubusercontent.com/IncepTools/brand/main/logo/mark-1024.png#gh-light-mode-only" alt="" width="76">
<img src="https://raw.githubusercontent.com/IncepTools/brand/main/logo/mark-dark-1024.png#gh-dark-mode-only" alt="" width="76">

# 🎙️ LiveKit Dashboard

**A production-grade admin & operator console for self-hosted [LiveKit](https://livekit.io/).**

Inspect rooms, manage participants, mint tokens, run SIP telephony, and watch real metrics & logs — all from one fast, self-contained console. No external Prometheus/Grafana stack required.

[![CI](https://github.com/IncepTools/livekit-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/IncepTools/livekit-dashboard/actions/workflows/ci.yml)
[![Release](https://github.com/IncepTools/livekit-dashboard/actions/workflows/release-please.yml/badge.svg)](https://github.com/IncepTools/livekit-dashboard/actions/workflows/release-please.yml)
[![Latest release](https://img.shields.io/github/v/release/IncepTools/livekit-dashboard?sort=semver)](https://github.com/IncepTools/livekit-dashboard/releases)
[![Container](https://img.shields.io/badge/ghcr.io-inceptools%2Flivekit--dashboard-blue?logo=docker)](https://github.com/IncepTools/livekit-dashboard/pkgs/container/livekit-dashboard)
[![License: CC BY-NC 4.0](https://img.shields.io/badge/License-CC_BY--NC_4.0-lightgrey.svg)](LICENSE)

<sub>Next.js 16 · React 19 · TypeScript 5.7 · Tailwind v4 · livekit-server-sdk v2</sub>

</div>

---

## Table of Contents

- [Features](#-features)
- [Quick Start (Docker)](#-quick-start-docker)
- [Run from Source](#-run-from-source)
- [Configuration](#-configuration)
- [Observability](#-observability-metrics--logs)
- [SIP Telephony](#-sip-telephony)
- [Architecture](#-architecture)
- [API Reference](#-api-reference)
- [Documentation](#-documentation)
- [Releases & Versioning](#-releases--versioning)
- [Contributing](#-contributing)
- [License](#-license)

---

The sidebar is organized into two audiences: **Business** (Dashboard, Dialer, Calls, Customers) for agents and managers, and **System** (Trunks, Rooms, Participants, Tokens, Monitoring, Logs, Settings) for operators and developers.

### Calls & Dialer (CRM)
- **Agent dialer** — a browser softphone: dialpad, outbound calling over a chosen SIP trunk/caller-ID, live audio room, and call wrap-up (disposition, priority, notes).
- **Live & incoming calls** — a panel lists in-progress inbound and outbound calls; **Answer** an inbound ring or **Join** any live call with one click. Removal from a room is reflected immediately as a cut/`dropped` call.
- **Calls CRM** — searchable, filterable call history with transcripts, per-message AI cost breakdowns, lifecycle timeline, recordings, and QA/follow-up fields.
- **Customers** — rolled-up per-contact view: call volume, spend, sentiment, last contact.
- **Accurate lifecycle** — distinct terminal statuses (`completed`, `no_answer`, `busy`, `canceled`, `failed`, `dropped`); missed/abandoned calls are never mislabeled as completed.

### Operations
- **Real-time room monitoring** — active sessions, participant counts, codecs, recording state, live history charts.
- **System & Call Monitoring** — per-tab sub-pages for LiveKit infra, call volume analytics, agent answer/failure KPIs, system host metrics, and server logs.
- **Participant management** — inspect tracks, mute, or remove participants directly from the UI.
- **Token generator** — mint signed JWTs with granular grants (publish/subscribe/admin/hidden, **SIP admin/call**), with shareable links & QR.
- **Egress & recording** — start/stop and track room recordings to your configured cloud storage.

### Telephony (SIP)
- **Trunk management** — create & manage **inbound** and **outbound** SIP trunks.
- **Dispatch rules** — route inbound calls to rooms (direct or per-caller), with PIN support.
- **Call analytics** — session lifecycle, join/leave counts, and durations derived from webhook events and live reconciliation.
- **Automatic room cleanup** — idle rooms are pruned: an agent left alone with no customer for 30s is cut, and empty rooms are deleted after 60s, so no LiveKit room lingers unused.

### Observability — self-contained, no external stack
- **Real metrics** — the app scrapes LiveKit's Prometheus `/metrics` endpoint + the server SDK and stores a **local SQLite time-series** (`node:sqlite`, zero native deps). CPU, memory, uptime, goroutines, network throughput, packet rates.
- **Persistent logs** — signature-verified LiveKit webhooks (+ a flexible SIP endpoint) are stored in SQLite and shown in a filterable Logs view.
- **Honest data** — every stat is real; host metrics show `n/a` until the Prometheus endpoint is configured (no fake numbers).

### Platform
- **One-command Docker deploy** from the GitHub Container Registry (multi-arch amd64/arm64).
- **Automated releases** — Conventional Commits → release-please → versioned, SBOM-attested images.
- **Polished UI** — dark mode, shadcn/ui, fully localized (English / हिन्दी).

---

## 🚀 Quick Start (Docker)

The fastest way to run the dashboard. Images are published to **GHCR**.

```yaml
# docker-compose.yml
services:
  livekit-dashboard:
    image: ghcr.io/inceptools/livekit-dashboard:latest
    container_name: livekit-dashboard
    restart: unless-stopped
    pull_policy: always
    ports:
      - "3000:3000"
    environment:
      LIVEKIT_URL: "http://your-livekit-host:7880"
      # Optional when browsers need a different public WebSocket endpoint:
      # LIVEKIT_CLIENT_URL: "wss://livekit.example.com"
      # Optional; auto-detects old LiveKit servers that only support /rtc:
      # LIVEKIT_CLIENT_SIGNAL_PATH: "auto"
      LIVEKIT_API_KEY: "your-api-key"
      LIVEKIT_API_SECRET: "your-api-secret"
      LIVEKIT_REGION: "auto"
      # Optional — enables real CPU/RAM/uptime/network metrics:
      LIVEKIT_PROMETHEUS_URL: "http://your-livekit-host:6789/metrics"
    volumes:
      - dashboard-data:/data   # persists the SQLite metrics + logs history

volumes:
  dashboard-data:
```

```sh
docker compose up -d
```

Open **http://localhost:3000**. The image already creates a writable `/data` volume and defaults the SQLite stores into it, so metric/log history survives restarts.

> The GHCR package is private by default. If pulling fails with `unauthorized`, either make the package public, or `docker login ghcr.io` with a token that has `read:packages`.

---

## 🧑‍💻 Run from Source

**Requirements:** [Bun](https://bun.sh/) **1.1+** (dependency management) and Node.js **20+** (runs Next.js), plus Docker (only if running a local LiveKit server).

```sh
git clone https://github.com/IncepTools/livekit-dashboard.git
cd livekit-dashboard
bun install

cp .env.example .env.local      # then edit with your LiveKit credentials
bun run dev                        # http://localhost:3000
```

Need a LiveKit server for local dev? A compose file (with Redis) is included:

```sh
cd livekit-server && docker compose up -d && cd ..
```

The `/login` route supports real OAuth (Google & Microsoft Entra ID) with optional tenant restriction and an approval workflow. Auth is **off** until you configure a provider; when off, `/login` falls back to a demo portal. **→ [docs/authentication-and-env.md](docs/authentication-and-env.md)** for the full setup.

---

## ⚙️ Configuration

All configuration is via environment variables. They are centrally **validated and type-coerced** at startup by [`env.mjs`](env.mjs) (`@t3-oss/env-nextjs` + `zod`) — a malformed value fails fast instead of silently falling back. Application code reads from the typed `env` object rather than `process.env`. Set `SKIP_ENV_VALIDATION=1` to bypass validation (e.g. during Docker image builds).

| Variable | Required | Default | Description |
|----------|:--------:|---------|-------------|
| `LIVEKIT_URL` | ✅ | — | LiveKit server URL for server-side SDK/API calls (e.g. `http://host:7880`) |
| `LIVEKIT_CLIENT_URL` | | `LIVEKIT_URL` converted to `ws`/`wss` | Browser-facing LiveKit signaling URL. Set this when `LIVEKIT_URL` is private/internal or LiveKit is behind a public reverse proxy. |
| `LIVEKIT_CLIENT_SIGNAL_PATH` | | `auto` | Browser signaling compatibility mode. `auto` probes `/rtc/v1/validate` and falls back to legacy `/rtc` when the server returns 404; set `v0` or `v1` to force. |
| `LIVEKIT_API_KEY` | ✅ | — | LiveKit API key |
| `LIVEKIT_API_SECRET` | ✅ | — | LiveKit API secret |
| `LIVEKIT_REGION` | | `auto` | Region label shown in the UI |
| `LIVEKIT_PROMETHEUS_URL` | | — | LiveKit `/metrics` URL; enables host metrics |
| `METRICS_DB_PATH` | | `/data/metrics.db` | SQLite metrics store path |
| `LOGS_DB_PATH` | | `/data/logs.db` | SQLite logs store path |
| `METRICS_SCRAPE_INTERVAL_MS` | | `15000` | Metrics scrape cadence |
| `METRICS_RETENTION_MS` | | `86400000` | Metrics retention (24h) |
| `LOGS_RETENTION_SECONDS` | | `1209600` | Logs retention (14d) |
| `CRON_SECRET` | | — | Bearer token to authorize `POST /api/cron` |
| `DATABASE_URL` | | — | Postgres URL for the events/calls store. Empty → local SQLite. |
| `DATABASE_SSL` | | auto | Force DB SSL on/off. Unset → on for remote hosts, off for localhost. |
| `LOG_API_GETS` | | `false` | Persist successful `GET` API calls (errors/writes always logged). |
| `LOG_DB_EVENTS` | | `true` | Emit console lines for DB-backed events. |

### Authentication

Optional OAuth via Auth.js (Google / Microsoft Entra ID), with tenant restriction and an approval workflow.

| Variable | Required | Default | Description |
|----------|:--------:|---------|-------------|
| `AUTH_ENABLED` | | auto | Force auth on/off. Unset → on when a provider is configured. |
| `AUTH_SECRET` | ⚠️ | — | JWT signing secret (`npx auth secret`). Required whenever NextAuth runs. |
| `AUTH_URL` | | — | Canonical app URL. |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | | — | Google OAuth credentials (both enable Google). |
| `AUTH_MICROSOFT_ENTRA_ID_ID` / `_SECRET` | | — | Entra credentials (both enable Entra). |
| `AUTH_MICROSOFT_ENTRA_ID_ISSUER` | | — | Entra issuer; single-tenant GUID locks login to one tenant. |
| `AUTH_ALLOWED_TENANTS` | | — | Allowed tenant GUIDs / email domains (comma-separated). |
| `AUTH_REQUIRE_TENANT` | | `false` | Require a tenant. |
| `AUTH_TENANT_AUTO_APPROVE` | | `true` | Auto-approve allowed-tenant users (when tenant system active). |
| `AUTH_AGENT_AUTO_APPROVE` | | `false` | Auto-approve when **no** tenant restriction is configured. |
| `AUTH_APPROVED_EMAILS` | | — | Always-approved email allow-list (comma-separated). |

**→ Full meanings, conditions, and setup recipes: [docs/authentication-and-env.md](docs/authentication-and-env.md).**

---

## 📊 Observability (Metrics & Logs)

The dashboard is its own tiny metrics collector and log store — **no Prometheus server, Grafana, or Loki needed**. A background collector scrapes LiveKit's `/metrics` + SDK on a schedule and writes a local SQLite time-series; webhooks stream events into a second SQLite store.

To light it up:
1. Add `prometheus_port: 6789` to your `livekit.yaml`, then set `LIVEKIT_PROMETHEUS_URL`.
2. Point LiveKit webhooks at `/api/webhooks/livekit` for the Logs view & call analytics.

**→ Full guide: [docs/observability.md](docs/observability.md)** (architecture, the three trigger paths, retention, and LiveKit setup).

---

## ☎️ SIP Telephony

Manage SIP trunks and dispatch rules from the **SIP Trunks** page, backed by the LiveKit `SipClient`:

- Create inbound/outbound trunks (UDP/TCP/TLS, IP or credential auth).
- Define dispatch rules to route inbound calls into rooms.
- Inbound SIP callers appear as room participants and flow into metrics/logs automatically.

Routing real calls requires the separate **`livekit-sip`** service running alongside your LiveKit server (shares Redis). See [docs/observability.md](docs/observability.md) and the LiveKit [SIP docs](https://docs.livekit.io/sip/).

---

## 🏗️ Architecture

| Layer | Technology |
|-------|------------|
| Framework | Next.js 16 (App Router, standalone output) |
| Language | TypeScript 5.7 |
| UI | React 19 + Tailwind v4 + shadcn/ui |
| Server SDK | `livekit-server-sdk` v2 |
| Storage | `node:sqlite` (built-in) — metrics + logs time-series |

The dashboard is a Next.js app whose API routes proxy the LiveKit Server SDK (server-side, so secrets never reach the browser). Live state uses optimized HTTP polling; webhooks and the metrics collector flow into SQLite.

**→ Deep dive: [docs/architecture.md](docs/architecture.md)**

---

## 📘 API Reference

Serverless routes that proxy the LiveKit SDK and serve the dashboard's data:

| Method | Route | Purpose |
|--------|-------|---------|
| `GET` | `/api/config` | Connection status & config |
| `GET/POST` | `/api/rooms` | List / create rooms |
| `GET/DELETE` | `/api/rooms/:name` | Room detail / terminate / kick |
| `POST` | `/api/tokens` | Mint access tokens |
| `GET/POST` | `/api/calls` | List calls (filters incl. `?live=1`) / place an outbound call |
| `GET/PATCH` | `/api/calls/:id` | Call detail (transcript, recordings) / update CRM fields |
| `POST` | `/api/calls/:id/hangup` | End a call and drain its room |
| `GET` | `/api/calls/:id/events` | Lifecycle events for a call |
| `GET` | `/api/calls/analytics` | Call volume analytics (inbound vs outbound) |
| `GET` | `/api/customers` | Rolled-up per-customer call stats |
| `GET` | `/api/users` | Participants across all rooms |
| `GET/POST` | `/api/egress` | List / control recordings |
| `GET/POST/DELETE` | `/api/trunks` | Manage SIP trunks |
| `GET/POST/DELETE` | `/api/dispatch-rules` | Manage SIP dispatch rules |
| `GET` | `/api/metrics` | Live + host metrics + chart history |
| `GET` | `/api/monitoring/*` | Focused health snapshots (livekit, calls, agents, system, logs) |
| `GET` | `/api/events` | Filterable webhook/log list |
| `POST` | `/api/webhooks/livekit` | Signature-verified LiveKit webhook receiver |
| `POST` | `/api/webhooks/livekit-sip` | Flexible SIP-provider webhook (JSON) |
| `POST` | `/api/cron` | Authenticated scrape/prune/reconcile trigger |

**→ Full request/response shapes: [docs/api-reference.md](docs/api-reference.md)**

---

## 📚 Documentation

| Doc | Contents |
|-----|----------|
| [Architecture](docs/architecture.md) | System design, data flow, call lifecycle, module layout |
| [Development](docs/development.md) | Local setup, adding pages/routes/translations, auth |
| [Coding Standards](docs/coding-standards.md) | Structure, layering, conventions, domain/call rules |
| [API Reference](docs/api-reference.md) | Endpoint request/response details |
| [Agent & Call-Data Integration](docs/agent-integration.md) | How agents push conversation, AI cost, transcripts & recordings |
| [Observability](docs/observability.md) | Metrics + logs pipeline, reconciliation, LiveKit setup |

---

## 🏷️ Releases & Versioning

This project follows [Semantic Versioning](https://semver.org/) and [Conventional Commits](https://www.conventionalcommits.org/). Releases are automated with [release-please](https://github.com/googleapis/release-please): merging conventional commits to `main` opens a release PR; merging that tags a version, publishes a GitHub Release, and pushes a multi-arch image to GHCR. See [CHANGELOG.md](CHANGELOG.md).

Pull a specific version:
```sh
docker pull ghcr.io/inceptools/livekit-dashboard:1.2.0   # or :latest
```

---

## 🤝 Contributing

Contributions are welcome! Please read:
- [Contributing Guidelines](CONTRIBUTING.md)
- [Security Policy](SECURITY.md) — report vulnerabilities privately

Use Conventional Commit messages (`feat:`, `fix:`, `docs:`, …) so releases and the changelog stay automated.

---

## 📜 License

Maintained by **[IncepTools](https://github.com/IncepTools)** under the **[Creative Commons Attribution-NonCommercial 4.0 International License (CC BY-NC 4.0)](LICENSE)**.

> You may copy, distribute, and modify the software for **non-commercial** purposes with attribution. Commercial use (e.g. selling access or bundling into a paid product) requires explicit permission from IncepTools.


---

<div align="center">

<a href="https://github.com/DataDack">
<img src="https://raw.githubusercontent.com/IncepTools/brand/main/sponsor/sponsored-by-datadack-900.png#gh-light-mode-only" alt="Sponsored by DataDack" height="56">
<img src="https://raw.githubusercontent.com/IncepTools/brand/main/sponsor/sponsored-by-datadack-dark-900.png#gh-dark-mode-only" alt="Sponsored by DataDack" height="56">
</a>

<sub>

An <a href="https://github.com/IncepTools">IncepTools</a> project &middot; <a href="https://www.datadack.com">datadack.com</a> &middot; <a href="https://github.com/DataDack">github.com/DataDack</a>

</sub>
</div>
