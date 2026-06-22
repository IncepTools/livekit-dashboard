# Observability: metrics & logs

The dashboard is self-contained — it acts as its own tiny metrics collector and
log store, backed by **SQLite** (`node:sqlite`, no native dependency). No
external Prometheus/Grafana/Loki stack is required.

## Architecture

```
                         ┌──────────────────────────────────────────┐
 LiveKit /metrics  ─────▶│  collector (scrape every 15s)             │
 (prometheus_port)       │   + LiveKit Server SDK (rooms/participants)│──▶ metrics.db
                         └──────────────────────────────────────────┘     (time-series)
                                                                                │
 LiveKit webhooks  ─────▶  /api/webhooks/livekit  (signature-verified) ──▶ app.db / Postgres
 SIP events        ─────▶  /api/webhooks/livekit-sip (JSON)            ──▶ (events + calls)
 API/server events ─────▶  route logger + boot hook                     ──▶ (system events)
                                                                                │
 Dashboard  ◀── /api/metrics (KPIs + chart history) ◀───────────────────────────┘
 Logs view  ◀── /api/events  (filterable log list)
```

### Storage
| Store | File (env) | Contents |
|-------|------------|----------|
| Metrics | `METRICS_DB_PATH` (default `/data/metrics.db`) | `samples(ts, name, value)` time-series |
| Logs/calls | `DB_PATH` / `LOGS_DB_PATH` (default `/data/app.db`) or `DATABASE_URL` | `webhook_events(...)` LiveKit/SIP/system/API logs + `calls(...)` SIP call lifecycle |

The metrics store uses SQLite WAL mode with `busy_timeout` for concurrent
read/write while the collector is writing. The logs/calls store uses SQLite by
default, or PostgreSQL when `DATABASE_URL=postgres://...` is set. In Docker,
both live on the `/data` named volume so history survives restarts.

## How collection is triggered
Three independent paths (any/all can be active):

1. **At boot** — `instrumentation.ts` starts the collector when the server
   process starts, so data is gathered even before the first page view.
2. **In-process interval** — a `setInterval` scrapes every
   `METRICS_SCRAPE_INTERVAL_MS` (default 15000) and prunes the metrics store.
3. **External cron** — `POST /api/cron` with `Authorization: Bearer $CRON_SECRET`
   and body `{"action":"all"}` (or `metrics` / `prune` / `prune-logs`). Use this
   if you prefer an external scheduler or run multiple replicas.

Logs retention runs hourly (boot hook) and on demand via `/api/cron`.

## Configuration (env)
| Variable | Default | Purpose |
|----------|---------|---------|
| `LIVEKIT_URL` / `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` | — | LiveKit server + SDK auth (required) |
| `LIVEKIT_PROMETHEUS_URL` | — | LiveKit `/metrics` URL, e.g. `http://livekit:6789/metrics`. Host metrics show `n/a` until set. |
| `DATABASE_URL` | — | Optional PostgreSQL URL for logs/calls. Leave empty to use SQLite. |
| `DATABASE_SSL` | auto | Force Postgres SSL on/off with `true` or `false`. Remote Postgres defaults to SSL; localhost defaults off. |
| `DB_PATH` | `/data/app.db` | SQLite path for logs/calls; takes precedence over `LOGS_DB_PATH`. |
| `METRICS_DB_PATH` | `/data/metrics.db` | metrics SQLite path |
| `LOGS_DB_PATH` | `/data/app.db` | legacy SQLite path for logs/calls |
| `METRICS_SCRAPE_INTERVAL_MS` | `15000` | scrape cadence |
| `METRICS_RETENTION_MS` | `86400000` (24h) | metrics retention |
| `LOGS_RETENTION_SECONDS` | `1209600` (14d) | logs retention |
| `LOG_API_GETS` | `false` | Persist successful GET API requests too. Errors and write actions are always logged. |
| `LOG_DB_EVENTS` | `true` | Print persisted DB events to the server console. Set `false` only if host logs are too noisy. |
| `CRON_SECRET` | — | bearer token required to call `/api/cron` |

## LiveKit server setup

### 1. Expose Prometheus metrics (for CPU/RAM/uptime/network)
In `livekit.yaml` (top level):
```yaml
prometheus_port: 6789
```
Verify: `curl -s http://<livekit-host>:6789/metrics | head`

### 2. Send webhooks (for the Logs view + call analytics)
In `livekit.yaml`:
```yaml
webhook:
  api_key: <one of your configured keys>
  urls:
    - http://<dashboard-host>:3000/api/webhooks/livekit
```
Events are signature-verified against `LIVEKIT_API_KEY`/`SECRET`.

## Docker
The published image already creates a writable `/data` volume and defaults both
DB paths into it. Mount a named volume to persist history:

```yaml
services:
  livekit-dashboard:
    image: ghcr.io/inceptools/livekit-dashboard:latest
    environment:
      LIVEKIT_URL: "http://<livekit-host>:7880"
      LIVEKIT_API_KEY: "..."
      LIVEKIT_API_SECRET: "..."
      LIVEKIT_PROMETHEUS_URL: "http://<livekit-host>:6789/metrics"
      CRON_SECRET: "<random-string>"   # optional, only if you use /api/cron
    volumes:
      - dashboard-data:/data
    ports:
      - "3000:3000"
volumes:
  dashboard-data:
```
