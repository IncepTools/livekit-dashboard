import { NextResponse } from "next/server"
import { getCallById, updateCallById, type UpsertCallInput } from "@/lib/db/repo"
import { withApiLogging } from "@/lib/server-logger"
import type { CallStatus } from "@/lib/db/models/call"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type Ctx = { params: Promise<{ id: string }> }

function parseId(id: string): number | null {
  const callId = Number(id)
  return Number.isFinite(callId) && callId > 0 ? callId : null
}

function text(value: unknown): string | null | undefined {
  if (value === null) return null
  if (typeof value !== "string") return undefined
  return value.trim() || null
}

function status(value: unknown): CallStatus | undefined {
  if (typeof value !== "string") return undefined
  const normalized = value.toLowerCase()
  if (
    normalized === "created" ||
    normalized === "ringing" ||
    normalized === "active" ||
    normalized === "completed" ||
    normalized === "failed" ||
    normalized === "no_answer" ||
    normalized === "busy" ||
    normalized === "canceled"
  ) return normalized
  return undefined
}

function json(value: unknown): unknown | undefined {
  return value === undefined ? undefined : value
}

async function handleGET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params
  const callId = parseId(id)
  if (!callId) return NextResponse.json({ error: "Invalid call id." }, { status: 400 })

  const call = await getCallById(callId)
  if (!call) return NextResponse.json({ error: "Call not found." }, { status: 404 })
  return NextResponse.json({ call })
}

async function handlePATCH(req: Request, ctx: Ctx) {
  const { id } = await ctx.params
  const callId = parseId(id)
  if (!callId) return NextResponse.json({ error: "Invalid call id." }, { status: 400 })

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 })
  }

  const patch: Partial<UpsertCallInput> = {
    status: status(body.status),
    customerId: text(body.customerId),
    customerName: text(body.customerName),
    customerPhone: text(body.customerPhone),
    customerEmail: text(body.customerEmail),
    customerCompany: text(body.customerCompany),
    agentId: text(body.agentId),
    agentName: text(body.agentName),
    queueName: text(body.queueName),
    campaignName: text(body.campaignName),
    vendorName: text(body.vendorName),
    language: text(body.language),
    intent: text(body.intent),
    disposition: text(body.disposition),
    priority: text(body.priority),
    sentiment: text(body.sentiment),
    summary: text(body.summary),
    notes: text(body.notes),
    tags: json(body.tags),
    flags: json(body.flags),
    transcript: json(body.transcript),
    vendor: json(body.vendor),
    costs: json(body.costs),
    latency: json(body.latency),
    quality: json(body.quality),
    recordings: json(body.recordings),
    crm: json(body.crm),
  }

  const updated = await updateCallById(callId, patch, { mergeJson: false })
  if (!updated) return NextResponse.json({ error: "Call not found." }, { status: 404 })
  return NextResponse.json({ ok: true, call: updated })
}

export const GET = withApiLogging("api.calls.detail", handleGET)
export const PATCH = withApiLogging("api.calls.update", handlePATCH)
