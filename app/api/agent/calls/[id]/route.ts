import { NextResponse } from "next/server"
import { authenticateAgentRequest } from "@/lib/agent-auth"
import { callsRepo, type UpsertCallInput } from "@/lib/db/repo"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type Ctx = { params: Promise<{ id: string }> }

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

function json(value: unknown): unknown {
  return value === undefined ? undefined : value
}

/**
 * Ingestion endpoint for AI/service agents. Authenticated by API key/secret
 * (Authorization: Bearer <keyId>:<secret>). Lets an agent push transcript
 * messages, costs, and CRM fields onto a call it owns (or claim an unmapped
 * call). Reuses mergeCallData so transcript appends and costs recompute exactly
 * like the webhook/dashboard paths.
 */
async function handlePATCH(req: Request, ctx: Ctx) {
  const agent = await authenticateAgentRequest(req)
  if (!agent) {
    return NextResponse.json({ error: "Invalid API credentials." }, { status: 401 })
  }

  const { id } = await ctx.params
  const callId = Number(id)
  if (!Number.isInteger(callId)) {
    return NextResponse.json({ error: "Invalid call id." }, { status: 400 })
  }

  const call = await callsRepo.getCallById(callId)
  if (!call) {
    return NextResponse.json({ error: "Call not found." }, { status: 404 })
  }

  // Ownership: the agent may write to its own calls, or claim an unowned one.
  const owner = (call.agentId as string | null) ?? null
  if (owner && owner !== agent.uuid) {
    return NextResponse.json({ error: "This call belongs to another agent." }, { status: 403 })
  }

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 })
  }

  const patch: Partial<UpsertCallInput> = {
    agentId: agent.uuid, // claim / reaffirm ownership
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

export const PATCH = withApiLogging("api.agent.calls.ingest", handlePATCH)
