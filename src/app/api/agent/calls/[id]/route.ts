import { NextResponse } from "next/server"
import { authenticateAgentRequest } from "@/lib/agent-auth"
import { callsRepo, type UpsertCallInput } from "@/lib/db/repo"
import { withApiLogging } from "@/lib/server-logger"
import type { AuthenticatedAgent } from "@/lib/agent-auth"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type Ctx = { params: Promise<{ id: string }> }
type OwnedCallResult =
  | { response: NextResponse; agent?: never; call?: never }
  | { response?: never; agent: AuthenticatedAgent; call: Record<string, unknown> }

function text(value: unknown): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  return typeof value === "string" ? value : String(value)
}

function num(value: unknown): number | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : undefined
}

function date(value: unknown): Date | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value
  if (typeof value === "string" || typeof value === "number") {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? undefined : d
  }
  return undefined
}

function status(value: unknown): UpsertCallInput["status"] | undefined {
  if (value === undefined || value === null || value === "") return undefined
  const normalized = String(value).toLowerCase().replace(/[\s-]+/g, "_")
  if (
    normalized === "created" ||
    normalized === "ringing" ||
    normalized === "active" ||
    normalized === "completed" ||
    normalized === "failed" ||
    normalized === "no_answer" ||
    normalized === "busy" ||
    normalized === "canceled" ||
    normalized === "dropped"
  ) return normalized
  return undefined
}

function json(value: unknown): unknown {
  return value === undefined ? undefined : value
}

function rec(value: unknown): Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function firstText(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim()
    if (typeof value === "number" || typeof value === "boolean") return String(value)
  }
  return null
}

function callContext(call: Record<string, unknown>, agent: { uuid: string; name: string | null; liveKitIdentity: string }) {
  const metadata = rec(call.metadata)
  const crm = rec(call.crm)
  const crmCustom = rec(crm.custom)
  const customer = rec(call.customer)
  return {
    id: call.id,
    room: call.room,
    direction: call.direction,
    status: call.status,
    agent: {
      id: agent.uuid,
      name: agent.name,
      liveKitIdentity: agent.liveKitIdentity,
    },
    customer: {
      id: firstText(call.customerId, call.customerRefId, customer.externalId, customer.id),
      name: firstText(call.customerName, customer.name, crm.customerName, crmCustom.customerName),
      phone: firstText(call.customerPhone, call.fromNumber, call.toNumber, customer.phone, crm.customerPhone, crmCustom.customerPhone),
      email: firstText(call.customerEmail, customer.email, crm.customerEmail, crmCustom.customerEmail),
      company: firstText(call.customerCompany, customer.company, crm.customerCompany, crmCustom.customerCompany),
      username: firstText(call.customerName, customer.name, metadata.username, crmCustom.username),
    },
    reason: firstText(call.intent, metadata.reason, metadata.callReason, crm.reason, crmCustom.reason, crmCustom.callReason),
    script: firstText(metadata.script, crm.script, crmCustom.script),
    campaignName: call.campaignName ?? null,
    queueName: call.queueName ?? null,
    metadata,
  }
}

async function loadOwnedCall(req: Request, ctx: Ctx): Promise<OwnedCallResult> {
  const agent = await authenticateAgentRequest(req)
  if (!agent) {
    return { response: NextResponse.json({ error: "Invalid API credentials." }, { status: 401 }) }
  }

  const { id } = await ctx.params
  const callId = Number(id)
  if (!Number.isInteger(callId)) {
    return { response: NextResponse.json({ error: "Invalid call id." }, { status: 400 }) }
  }

  const call = await callsRepo.getCallById(callId)
  if (!call) {
    return { response: NextResponse.json({ error: "Call not found." }, { status: 404 }) }
  }

  return { agent, call }
}

async function handleGET(req: Request, ctx: Ctx) {
  const loaded = await loadOwnedCall(req, ctx)
  if (loaded.response) return loaded.response
  return NextResponse.json({ call: callContext(loaded.call, loaded.agent) })
}

/**
 * Ingestion endpoint for AI/service agents. Authenticated by API key/secret
 * (Authorization: Bearer <keyId>:<secret>). Lets an agent push transcript
 * messages, costs, and CRM fields onto a call resolved for its room. The patch
 * claims/reaffirms the authenticated runtime agent so rows pre-created by
 * LiveKit/dashboard webhooks can still be updated by the Go agent.
 */
async function handlePATCH(req: Request, ctx: Ctx) {
  const loaded = await loadOwnedCall(req, ctx)
  if (loaded.response) return loaded.response
  const { agent, call } = loaded

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 })
  }

  const patch: Partial<UpsertCallInput> = {
    agentId: agent.uuid, // claim / reaffirm ownership
    status: status(body.status),
    answeredAt: date(body.answeredAt),
    endedAt: date(body.endedAt),
    durationSec: num(body.durationSec),
    disconnectReason: text(body.disconnectReason),
    error: text(body.error),
    disposition: text(body.disposition),
    sentiment: text(body.sentiment),
    summary: text(body.summary),
    intent: text(body.intent),
    language: text(body.language),
    priority: text(body.priority),
    queueName: text(body.queueName),
    campaignName: text(body.campaignName),
    vendorName: text(body.vendorName),
    notes: text(body.notes),
    tags: json(body.tags),
    flags: json(body.flags),
    transcript: json(body.transcript ?? body.messages),
    costs: json(body.costs),
    vendor: json(body.vendor),
    latency: json(body.latency),
    quality: json(body.quality),
    metadata: json(body.metadata),
  }

  const match = {
    sipCallId: (call.sipCallId as string | null) ?? null,
    room: (call.room as string | null) ?? null,
    participantIdentity: (call.participantIdentity as string | null) ?? null,
  }
  const updated = await callsRepo.mergeCallData(match, patch)
  return NextResponse.json({ call: updated })
}

export const GET = withApiLogging("api.agent.calls.get", handleGET)
export const PATCH = withApiLogging("api.agent.calls.ingest", handlePATCH)
