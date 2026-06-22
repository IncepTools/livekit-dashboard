/**
 * Repository layer over the Sequelize models — all event/call reads & writes
 * go through here so routes stay thin and the SQL stays in one place.
 */

import { Op } from "sequelize"
import { db } from "./index"
import type { EventLevel, EventSource } from "./models/webhook-event"
import type { CallDirection, CallStatus } from "./models/call"

function logRecordedEvent(input: RecordEventInput): void {
  if (process.env.LOG_DB_EVENTS === "false") return
  const ts = new Date(input.ts * 1000).toISOString()
  const label = `${input.source}.${input.event}`
  const message = input.message ? ` - ${input.message}` : ""
  const line = `[livekit-dashboard] ${ts} ${input.level.toUpperCase()} ${label}${message}`
  if (input.level === "error") console.error(line)
  else if (input.level === "warn") console.warn(line)
  else console.info(line)
}

// ---------- Webhook events ----------

export interface RecordEventInput {
  id: string
  ts: number
  source: EventSource
  level: EventLevel
  event: string
  room?: string | null
  participant?: string | null
  callId?: string | null
  sipCallId?: string | null
  message?: string | null
  raw?: unknown
}

export async function recordEvent(input: RecordEventInput): Promise<void> {
  const { WebhookEvent } = await db()
  await WebhookEvent.upsert({
    id: input.id,
    ts: input.ts,
    source: input.source,
    level: input.level,
    event: input.event,
    room: input.room ?? null,
    participant: input.participant ?? null,
    callId: input.callId ?? null,
    sipCallId: input.sipCallId ?? null,
    message: input.message ?? null,
    raw: input.raw ?? null,
  })
  logRecordedEvent(input)
}

export interface ListEventsOptions {
  page?: number
  pageSize?: number
  level?: string | null
  source?: string | null
  room?: string | null
  participant?: string | null
  event?: string | null
  q?: string | null
  sinceTs?: number | null
}

export async function listEvents(opts: ListEventsOptions = {}) {
  const { WebhookEvent } = await db()
  const page = Math.max(1, opts.page ?? 1)
  const pageSize = Math.min(200, Math.max(1, opts.pageSize ?? 50))

  const where: Record<string, unknown> = {}
  if (opts.level && opts.level !== "all") where.level = opts.level
  if (opts.source && opts.source !== "all") where.source = opts.source
  if (opts.room && opts.room !== "all") where.room = opts.room
  if (opts.participant) where.participant = opts.participant
  if (opts.event && opts.event !== "all") where.event = opts.event
  if (opts.sinceTs) where.ts = { [Op.gte]: opts.sinceTs }
  if (opts.q) {
    const like = `%${opts.q}%`
    where[Op.or as unknown as string] = [
      { event: { [Op.like]: like } },
      { room: { [Op.like]: like } },
      { participant: { [Op.like]: like } },
      { message: { [Op.like]: like } },
    ]
  }

  const { rows, count } = await WebhookEvent.findAndCountAll({
    where,
    order: [["ts", "DESC"], ["created_at", "DESC"]],
    limit: pageSize,
    offset: (page - 1) * pageSize,
  })

  return {
    events: rows.map((r) => r.toJSON()),
    total: count,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(count / pageSize)),
  }
}

export async function clearEvents(): Promise<void> {
  const { WebhookEvent } = await db()
  await WebhookEvent.destroy({ where: {}, truncate: true })
}

/** Delete events older than the retention window (seconds). */
export async function pruneEvents(retainSeconds: number): Promise<void> {
  const { WebhookEvent } = await db()
  const cutoff = Math.floor(Date.now() / 1000) - Math.max(0, retainSeconds)
  await WebhookEvent.destroy({ where: { ts: { [Op.lt]: cutoff } } })
}

export async function eventFacets() {
  const { WebhookEvent } = await db()
  const distinct = async (col: string) => {
    const rows = await WebhookEvent.findAll({
      attributes: [col],
      group: [col],
      order: [[col, "ASC"]],
      limit: 200,
      raw: true,
    })
    return rows.map((r) => (r as unknown as Record<string, unknown>)[col]).filter((v): v is string => Boolean(v))
  }
  const [rooms, eventTypes, sources] = await Promise.all([
    distinct("room"),
    distinct("event"),
    distinct("source"),
  ])
  return { rooms, eventTypes, sources, participants: [] as string[] }
}

export async function eventCountsSince(windowSeconds: number) {
  const { WebhookEvent } = await db()
  const since = Math.floor(Date.now() / 1000) - Math.max(0, windowSeconds)
  const rows = (await WebhookEvent.findAll({
    attributes: ["level", [WebhookEvent.sequelize!.fn("COUNT", "*"), "c"]],
    where: { ts: { [Op.gte]: since } },
    group: ["level"],
    raw: true,
  })) as unknown as Array<{ level: string; c: number }>
  const out = { info: 0, warn: 0, error: 0 }
  for (const r of rows) if (r.level in out) (out as Record<string, number>)[r.level] = Number(r.c) || 0
  return out
}

// ---------- Calls ----------

export interface UpsertCallInput {
  direction: CallDirection
  status?: CallStatus
  room?: string | null
  participantId?: string | null
  participantIdentity?: string | null
  sipCallId?: string | null
  trunkId?: string | null
  fromNumber?: string | null
  toNumber?: string | null
  region?: string | null
  startedAt?: Date | null
  answeredAt?: Date | null
  endedAt?: Date | null
  durationSec?: number | null
  disconnectReason?: string | null
  error?: string | null
  metadata?: unknown
}

export async function createCall(input: UpsertCallInput) {
  const { Call } = await db()
  const row = await Call.create({
    ...input,
    direction: input.direction,
    status: input.status ?? "created",
    startedAt: input.startedAt ?? new Date(),
  } as never)
  return row.toJSON()
}

/** Match an existing call by SIP id or room+identity, else create it. */
export async function upsertCall(match: { sipCallId?: string | null; room?: string | null; participantIdentity?: string | null }, patch: Partial<UpsertCallInput> & { direction?: CallDirection }) {
  const { Call } = await db()
  let row = null
  if (match.sipCallId) row = await Call.findOne({ where: { sipCallId: match.sipCallId } })
  if (!row && match.room && match.participantIdentity) {
    row = await Call.findOne({
      where: { room: match.room, participantIdentity: match.participantIdentity },
      order: [["created_at", "DESC"]],
    })
  }
  if (!row) {
    row = await Call.create({
      direction: patch.direction ?? "inbound",
      status: patch.status ?? "active",
      startedAt: patch.startedAt ?? new Date(),
      sipCallId: match.sipCallId ?? null,
      room: match.room ?? null,
      participantIdentity: match.participantIdentity ?? null,
      ...patch,
    } as never)
    return row.toJSON()
  }
  await row.update(patch as never)
  return row.toJSON()
}

export async function listCalls(opts: { page?: number; pageSize?: number; direction?: string | null; status?: string | null; q?: string | null } = {}) {
  const { Call } = await db()
  const page = Math.max(1, opts.page ?? 1)
  const pageSize = Math.min(200, Math.max(1, opts.pageSize ?? 50))
  const where: Record<string, unknown> = {}
  if (opts.direction && opts.direction !== "all") where.direction = opts.direction
  if (opts.status && opts.status !== "all") where.status = opts.status
  if (opts.q) {
    const like = `%${opts.q}%`
    where[Op.or as unknown as string] = [
      { toNumber: { [Op.like]: like } },
      { fromNumber: { [Op.like]: like } },
      { room: { [Op.like]: like } },
      { sipCallId: { [Op.like]: like } },
      { participantIdentity: { [Op.like]: like } },
    ]
  }
  const { rows, count } = await Call.findAndCountAll({
    where,
    order: [["created_at", "DESC"]],
    limit: pageSize,
    offset: (page - 1) * pageSize,
  })
  return {
    calls: rows.map((r) => r.toJSON()),
    total: count,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(count / pageSize)),
  }
}

/** Calls still in progress (created/ringing/active) — used by the poll-based reconciler. */
export async function findOpenCalls() {
  const { Call } = await db()
  const rows = await Call.findAll({
    where: { status: { [Op.in]: ["created", "ringing", "active"] } },
    order: [["created_at", "ASC"]],
  })
  return rows.map((r) => r.toJSON())
}

/** Mark a call ended/terminal with a computed duration. */
export async function markCallEnded(id: number, status: CallStatus, reason?: string) {
  const { Call } = await db()
  const row = await Call.findByPk(id)
  if (!row) return
  const answered = row.get("answeredAt") as Date | null
  const startedAt = (row.get("startedAt") as Date | null) || (row.get("createdAt") as Date)
  const base = answered || startedAt
  const durationSec = base ? Math.max(0, Math.round((Date.now() - new Date(base).getTime()) / 1000)) : null
  await row.update({ status, endedAt: new Date(), durationSec, disconnectReason: reason ?? row.get("disconnectReason") } as never)
}

export async function callsSummary(windowSeconds: number) {
  const { Call } = await db()
  const since = new Date(Date.now() - Math.max(0, windowSeconds) * 1000)
  const [active, finished, recent] = await Promise.all([
    Call.count({ where: { status: "active" } }),
    Call.count({ where: { status: "completed", createdAt: { [Op.gte]: since } } as Record<string, unknown> }),
    Call.findAll({ where: { endedAt: { [Op.ne]: null }, createdAt: { [Op.gte]: since } } as Record<string, unknown>, attributes: ["durationSec"], raw: true }),
  ])
  const durations = (recent as Array<{ durationSec: number | null }>).map((r) => r.durationSec || 0).filter((d) => d > 0)
  const avg = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 0
  return { active, finished, avgDurationSec: avg }
}
