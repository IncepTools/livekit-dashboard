import { NextResponse } from "next/server"
import { authenticateAgentRequest } from "@/lib/agent-auth"
import { callsRepo, type UpsertCallInput } from "@/lib/db/repo"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

function clean(value: unknown): string | null {
  if (typeof value !== "string") return value === null || value === undefined ? null : String(value)
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function rec(value: unknown): Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function firstString(...values: unknown[]): string | null {
  for (const value of values) {
    const text = clean(value)
    if (text) return text
  }
  return null
}

function direction(value: unknown): UpsertCallInput["direction"] {
  return String(value ?? "").toLowerCase() === "outbound" ? "outbound" : "inbound"
}

function status(value: unknown): UpsertCallInput["status"] {
  const normalized = String(value ?? "").toLowerCase().replace(/[\s-]+/g, "_")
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
  return "active"
}

function buildContext(call: Record<string, unknown>, agent: { uuid: string; name: string | null; liveKitIdentity: string }) {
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
      id: firstString(call.customerId, call.customerRefId, customer.externalId, customer.id),
      name: firstString(call.customerName, customer.name, crm.customerName, crmCustom.customerName),
      phone: firstString(call.customerPhone, call.fromNumber, call.toNumber, customer.phone, crm.customerPhone, crmCustom.customerPhone),
      email: firstString(call.customerEmail, customer.email, crm.customerEmail, crmCustom.customerEmail),
      company: firstString(call.customerCompany, customer.company, crm.customerCompany, crmCustom.customerCompany),
      username: firstString(call.customerName, customer.name, metadata.username, crmCustom.username),
    },
    reason: firstString(call.intent, metadata.reason, metadata.callReason, crm.reason, crmCustom.reason, crmCustom.callReason),
    script: firstString(metadata.script, crm.script, crmCustom.script),
    campaignName: call.campaignName ?? null,
    queueName: call.queueName ?? null,
    metadata,
  }
}

async function handlePOST(req: Request) {
  const agent = await authenticateAgentRequest(req)
  if (!agent) {
    return NextResponse.json({ error: "Invalid API credentials." }, { status: 401 })
  }

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 })
  }

  const room = clean(body.room ?? body.roomName)
  if (!room) {
    return NextResponse.json({ error: "room is required." }, { status: 400 })
  }
  const participantIdentity = clean(body.participantIdentity ?? body.participant ?? body.identity)
  const existing = await callsRepo.findCallByMatch({ room, participantIdentity })

  const callDirection = direction(body.direction ?? existing?.direction)
  const phone = clean(body.phoneNumber ?? body.phone ?? body.callerNumber)
  const patch: Partial<UpsertCallInput> & { direction: UpsertCallInput["direction"] } = {
    direction: callDirection,
    status: status(body.status),
    room,
    participantIdentity,
    participantId: clean(body.participantId),
    sipCallId: clean(body.sipCallId),
    trunkId: clean(body.trunkId),
    fromNumber: callDirection === "inbound" ? phone : clean(body.fromNumber),
    toNumber: callDirection === "outbound" ? phone : clean(body.toNumber),
    customerPhone: phone,
    customerName: clean(body.customerName ?? body.username),
    agentId: agent.uuid,
    intent: clean(body.reason ?? body.intent),
    campaignName: clean(body.campaignName),
    queueName: clean(body.queueName),
    metadata: {
      source: "calling-agent",
      dashboardAgentId: agent.uuid,
      username: clean(body.username),
      reason: clean(body.reason),
      script: clean(body.script),
    },
  }

  const call = await callsRepo.upsertCall({ room, participantIdentity, sipCallId: patch.sipCallId }, patch)
  return NextResponse.json({ call: buildContext(call as Record<string, unknown>, agent) })
}

export const POST = withApiLogging("api.agent.calls.resolve", handlePOST)
