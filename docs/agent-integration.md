# Agent & Call-Data Integration

How an AI voice agent (or any external call/CRM system) pushes **conversation messages, per-message AI cost, transcripts, recordings, and CRM detail** into a call so it shows up in the **Calls CRM**, cost analytics, and dashboards.

There are two inbound paths:

| Path | Sender | Status inference | Use it for |
|------|--------|------------------|------------|
| `POST /api/webhooks/livekit` | LiveKit server | **off** — status from lifecycle only | room/participant transport events (signature-verified) |
| `POST /api/webhooks/livekit-sip` | your agent / SIP provider | **on** — `event` name can imply status | conversation, cost, transcript, recordings, CRM, semantic call events |

This document is about the second one — the **agent ingestion endpoint**. It accepts arbitrary JSON, normalizes it (`lib/call-crm.ts` → `normalizeCallWebhook`), and merges it into the matching call.

> Live contract reference: `GET /api/webhooks/livekit-sip` returns a self-describing example payload at runtime.

---

## 1. Identify the call (matching)

Every payload must let the server find the call row. Provide either:

- **`sipCallId`** (preferred, stable across the whole call), or
- **`room` + `participant`** (used when no SIP id is available).

```jsonc
{ "sipCallId": "SCL_xxx" }                 // best
{ "room": "support-123", "participant": "caller-1" }   // fallback
```

If no existing call matches and a `room` is given, the latest open call in that room is used; otherwise a new call row is created. Matching logic: `findCallByMatch` → `findLatestCallByRoom` in `lib/db/repo.ts`.

---

## 2. Send incrementally — everything merges

You do **not** have to send one big payload at the end. Post as the conversation progresses; each event merges additively into the same call:

- **Scalar fields** (status, disposition, customer, agent, …) are upserted — the latest non-empty value wins. Empty values never overwrite a captured identity field (`sipCallId`, `trunkId`, `fromNumber`, `toNumber`, `participantId`, `participantIdentity`, `region`, `room`).
- **JSON aggregates** (`costs`, `latency`, `quality`, `vendor`, `crm`, `metadata`) deep-merge.
- **`tags` / `flags`** arrays union.
- **`transcript[]`** appends only *new* messages — deduplicated by `externalId` (or by `at + role + text` when no id). Re-sending the same message is a no-op, so retries are safe (idempotent).
- **`recordings[]`** appends, deduplicated by `url`.

Typical flow: stream `transcript` lines + incremental `costs` during the call, then send a final `event: "call.completed"` with `status`, `endedAt`, `disposition`, `summary`, totals.

---

## 3. Cost model

Cost can be supplied at two levels; the dashboard reconciles them into one denormalized `Call.costTotal` (used for SQL sort/sum) plus a per-message breakdown.

**Per-message** (preferred — drives the cost-per-message view): each `transcript[]` item carries its own channel costs.

```jsonc
{
  "id": "m2", "at": "2026-06-23T10:00:09Z", "role": "agent",
  "text": "Let me check that for you.",
  "model": "gpt-4o", "tokens": 240,
  "costs": {
    "stt": { "amount": 0.0001 },
    "llm": { "amount": 0.0012 },
    "tts": { "amount": 0.0003 }
  },
  "latency": { "sttMs": 170, "llmMs": 600, "ttsMs": 210 },
  "vendor":  { "stt": "deepgram", "llm": "openai", "tts": "elevenlabs" }
}
```

Each message becomes a `call_messages` row with `sttCost / llmCost / ttsCost`, `sttMs / llmMs / ttsMs`, `sttVendor / llmVendor / ttsVendor`, `model`, `tokens`, `currency`.

**Call-level** (optional rollup): a `costs` object on the payload root.

```jsonc
"costs": {
  "currency": "USD",
  "total": 0.0421,                                  // explicit total wins if present
  "stt": { "amount": 0.004, "seconds": 196, "vendor": "deepgram", "model": "nova-2" },
  "llm": { "amount": 0.031, "tokens": 5400, "vendor": "openai", "model": "gpt-4o" },
  "tts": { "amount": 0.0071, "vendor": "elevenlabs", "model": "turbo-v2" }
}
```

**Aggregation precedence** (`recomputeCallCostTotal` + `summarizeCallCost`):

1. explicit call-level `costs.total` (or `costs.amount`), else
2. sum of call-level `costs.stt+llm+tts` amounts, else
3. sum of every message's `stt+llm+tts` cost.

Currency comes from `costs.currency`, else the first message currency, else `USD`.

> Channel amounts accept `{ amount }` or `{ cost }`, and the flat aliases `sttCost`/`stt_cost` etc. Send numbers, not strings, where possible (strings are coerced).

---

## 4. Field reference

All optional except a matching key. Unknown keys are preserved under `crm.custom`. Nested objects (`customer`, `contact`, `agent`, `crm`, `payload`, `data`) and dotted keys (`customer.name`) are both accepted.

| Group | Keys (aliases accepted) |
|-------|--------------------------|
| Identity | `sipCallId`, `room`, `participant`, `participantId`, `trunkId` |
| Direction/lifecycle | `direction`, `status`, `startedAt`, `answeredAt`, `endedAt`, `durationSec`, `disconnectReason`, `error` |
| Customer | `customer.{id,name,phone,email,company}` (or `customerName`, `contactPhone`, …) |
| Agent/routing | `agent.{id,name}`, `queueName`, `campaignName`, `language`, `intent`, `priority` |
| Outcome | `disposition`, `sentiment`, `summary`, `notes`, `tags[]`, `flags[]` |
| AI/vendor | `vendor.{telephony,stt,llm,tts}`, `latency.{sttMs,llmMs,ttsMs,firstTokenMs,totalMs}`, `quality.{score,csat,compliance,escalationRisk}` |
| Conversation | `transcript[]` (per-message: `id,at,role,speaker,text,sentiment,intent,language,model,tokens,costs,latency,vendor`) |
| Media | `recordings[]` (`url,kind,mimeType,durationSec,sizeBytes,egressId,startedAt`) |
| Custom | `customFields` / `custom` / `extra` → stored under `crm.custom` |

`status` must normalize to one of: `created`, `ringing`, `active`, `completed`, `failed`, `no_answer`, `busy`, `canceled`, `dropped`. If omitted, it is inferred from `event` (e.g. `call.completed` → `completed`). When `status` is terminal, the call's room is drained automatically.

---

## 5. Data model

```
calls (1) ──< call_messages   (one row per transcript line, with channel cost/latency/vendor)
       (1) ──< call_recordings (one row per artifact)
       (1) ──  customers       (resolved/denormalized from phone + direction)
```

- `Call.costTotal` / `Call.currency` are denormalized rollups (kept current on every merge) so listing/sorting/summing by cost scales without scanning messages.
- `GET /api/calls/:id` reassembles `transcript[]` (ordered by `idx`) and `recordings[]` for the detail view.
- Models: `lib/db/models/call.ts`, `call-message.ts`, `call-recording.ts`, `customer.ts`.

---

## 6. Examples

**Incremental message during the call:**

```sh
curl -X POST http://localhost:3000/api/webhooks/livekit-sip \
  -H 'Content-Type: application/json' \
  -d '{
    "event": "agent.message",
    "sipCallId": "SCL_xxx",
    "transcript": [{
      "id": "m2", "at": "2026-06-23T10:00:09Z", "role": "agent",
      "text": "Let me check that for you.", "model": "gpt-4o", "tokens": 240,
      "costs": { "llm": { "amount": 0.0012 }, "tts": { "amount": 0.0003 }, "stt": { "amount": 0.0001 } }
    }]
  }'
```

**Final settlement at hang-up:**

```sh
curl -X POST http://localhost:3000/api/webhooks/livekit-sip \
  -H 'Content-Type: application/json' \
  -d '{
    "event": "call.completed", "sipCallId": "SCL_xxx", "status": "completed",
    "endedAt": "2026-06-23T10:03:20Z", "durationSec": 196,
    "disposition": "resolved", "sentiment": "negative",
    "summary": "Customer disputed a charge; refund issued.",
    "costs": { "currency": "USD", "total": 0.0421 },
    "recordings": [{ "url": "https://.../rec.mp3", "kind": "audio", "durationSec": 196 }]
  }'
```

Both responses are `{ "ok": true }`. See the full annotated payload via `GET /api/webhooks/livekit-sip`.

---

## 7. Where it surfaces

- **Calls CRM** (`/calls`, `/calls/:id`) — transcript timeline, per-message cost/latency/vendor, recordings, CRM fields.
- **Customers** (`/customers`) — spend and volume rolled up per contact.
- **Dashboard / Monitoring** — cost and call KPIs aggregate from `Call.costTotal`.

See also: [API Reference → Calls](api-reference.md#calls) and [Architecture → Call Lifecycle](architecture.md#4-call-lifecycle--reconciliation-flow).
