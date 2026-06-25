import { randomUUID } from "node:crypto"
import { eventsRepo } from "@/lib/db/repo"
import type { EventLevel, EventSource } from "@/lib/db/models/webhook-event"
import { env } from "@/env.mjs"

interface ServerLogInput {
  id?: string
  ts?: number
  source?: EventSource
  level?: EventLevel
  event: string
  room?: string | null
  participant?: string | null
  callId?: string | null
  sipCallId?: string | null
  message?: string | null
  raw?: unknown
}

interface WriteOptions {
  persist?: boolean
}

interface ApiLogOptions {
  event: string
  message?: string
  raw?: Record<string, unknown>
  persistGetSuccess?: boolean
}

function getPath(req: Request): string {
  try {
    return new URL(req.url).pathname
  } catch {
    return req.url
  }
}

function serializeError(err: unknown): Record<string, unknown> {
  if (err instanceof Error) {
    return { name: err.name, message: err.message, stack: err.stack }
  }
  return { message: String(err) }
}

function shouldPersistApi(req: Request, status: number, opts?: ApiLogOptions): boolean {
  if (status >= 400) return true
  if (req.method !== "GET") return true
  if (opts?.persistGetSuccess) return true
  return env.LOG_API_GETS
}

let lastDbLogWarningAt = 0

async function persistLog(input: Required<Pick<ServerLogInput, "event">> & ServerLogInput): Promise<void> {
  try {
    await eventsRepo.recordEvent({
      id: input.id ?? randomUUID(),
      ts: input.ts ?? Math.floor(Date.now() / 1000),
      source: input.source ?? "system",
      level: input.level ?? "info",
      event: input.event,
      room: input.room ?? null,
      participant: input.participant ?? null,
      callId: input.callId ?? null,
      sipCallId: input.sipCallId ?? null,
      message: input.message ?? null,
      raw: input.raw ?? null,
    })
  } catch (err) {
    const now = Date.now()
    if (now - lastDbLogWarningAt > 60_000) {
      lastDbLogWarningAt = now
      const msg = err instanceof Error ? err.message : String(err)
      console.warn(`[livekit-dashboard] log database unavailable: ${msg}`)
    }
  }
}

export async function logServerEvent(input: ServerLogInput, opts: WriteOptions = {}): Promise<void> {
  if (opts.persist === false) return
  await persistLog(input)
}

export async function logApiResponse(req: Request, status: number, startedAt: number, opts: ApiLogOptions): Promise<void> {
  const durationMs = Date.now() - startedAt
  const path = getPath(req)
  const level: EventLevel = status >= 500 ? "error" : status >= 400 ? "warn" : "info"
  const message = opts.message ?? `${req.method} ${path} -> ${status} in ${durationMs}ms`
  await logServerEvent(
    {
      source: "system",
      level,
      event: opts.event,
      message,
      raw: {
        method: req.method,
        path,
        status,
        durationMs,
        requestId: req.headers.get("x-request-id") || req.headers.get("x-vercel-id") || null,
        ...opts.raw,
      },
    },
    { persist: shouldPersistApi(req, status, opts) },
  )
}

export async function logApiException(req: Request, err: unknown, startedAt: number, opts: ApiLogOptions): Promise<void> {
  const durationMs = Date.now() - startedAt
  const path = getPath(req)
  await logServerEvent({
    source: "system",
    level: "error",
    event: opts.event,
    message: opts.message ?? `${req.method} ${path} threw after ${durationMs}ms`,
    raw: {
      method: req.method,
      path,
      durationMs,
      requestId: req.headers.get("x-request-id") || req.headers.get("x-vercel-id") || null,
      error: serializeError(err),
      ...opts.raw,
    },
  })
}

type RouteHandler<TCtx> = (req: Request, ctx: TCtx) => Promise<Response> | Response

export function withApiLogging<TCtx>(
  event: string,
  handler: RouteHandler<TCtx>,
  opts: Omit<ApiLogOptions, "event"> = {},
): RouteHandler<TCtx> {
  return async (req, ctx) => {
    const startedAt = Date.now()
    try {
      const response = await handler(req, ctx)
      await logApiResponse(req, response.status, startedAt, { ...opts, event })
      return response
    } catch (err) {
      await logApiException(req, err, startedAt, { ...opts, event })
      throw err
    }
  }
}
