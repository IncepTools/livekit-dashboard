/**
 * Webhook / system event repository — append, query, prune the webhook_events
 * table that backs the Events page and per-call timelines.
 *
 * Exposed as the `eventsRepo` singleton.
 */

import { Op } from "sequelize"
import { db } from "@/lib/db"
import type { EventLevel, EventSource } from "@/lib/db/models/webhook-event"
import { env } from "@/env.mjs"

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

class EventsRepository {
  async recordEvent(input: RecordEventInput): Promise<void> {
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
    this.log(input)
  }

  async listEvents(opts: ListEventsOptions = {}) {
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

  async clearEvents(): Promise<void> {
    const { WebhookEvent } = await db()
    await WebhookEvent.destroy({ where: {}, truncate: true })
  }

  /** Delete events older than the retention window (seconds). */
  async pruneEvents(retainSeconds: number): Promise<void> {
    const { WebhookEvent } = await db()
    const cutoff = Math.floor(Date.now() / 1000) - Math.max(0, retainSeconds)
    await WebhookEvent.destroy({ where: { ts: { [Op.lt]: cutoff } } })
  }

  async eventFacets() {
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

  async eventCountsSince(windowSeconds: number) {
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

  private log(input: RecordEventInput): void {
    if (!env.LOG_DB_EVENTS) return
    const ts = new Date(input.ts * 1000).toISOString()
    const label = `${input.source}.${input.event}`
    const message = input.message ? ` - ${input.message}` : ""
    const line = `[livekit-dashboard] ${ts} ${input.level.toUpperCase()} ${label}${message}`
    if (input.level === "error") console.error(line)
    else if (input.level === "warn") console.warn(line)
    else console.info(line)
  }
}

export const eventsRepo = new EventsRepository()
