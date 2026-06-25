import { NextResponse } from "next/server"
import { isLiveKitConfigured, getSipClient } from "@/lib/livekit-server"
import { callsRepo, type CallFilters } from "@/lib/db/repo"
import { logServerEvent, withApiLogging } from "@/lib/server-logger"
import { normalizeDialNumber } from "@/lib/phone-number"
import { authEnabled } from "@/auth"
import { currentAgent } from "@/lib/current-agent"
import { env } from "@/env.mjs"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

async function handleGET(req: Request) {
  if (authEnabled && !(await currentAgent())) {
    return NextResponse.json({ error: "Authentication required.", calls: [], total: 0 }, { status: 401 })
  }
  const url = new URL(req.url)
  const sp = url.searchParams
  const num = (k: string, d: number) => {
    const v = Number(sp.get(k))
    return Number.isFinite(v) && v > 0 ? v : d
  }
  const epoch = (k: string): number | null => {
    const v = sp.get(k)
    if (!v) return null
    const n = Number(v)
    if (Number.isFinite(n) && n > 0) return n > 1e12 ? Math.floor(n / 1000) : n
    const d = Date.parse(v)
    return Number.isNaN(d) ? null : Math.floor(d / 1000)
  }
  const filters: CallFilters = {
    direction: sp.get("direction"),
    status: sp.get("status"),
    priority: sp.get("priority"),
    sentiment: sp.get("sentiment"),
    agent: sp.get("agent"),
    campaign: sp.get("campaign"),
    queue: sp.get("queue"),
    from: epoch("from"),
    to: epoch("to"),
    q: sp.get("q"),
    live: sp.get("live") === "1" || sp.get("live") === "true",
  }
  try {
    const [result, stats, facets] = await Promise.all([
      callsRepo.listCalls({ ...filters, page: num("page", 1), pageSize: num("pageSize", 50), sort: sp.get("sort"), order: sp.get("order") }),
      callsRepo.callStats(filters),
      callsRepo.callFacets(),
    ])
    return NextResponse.json({ ...result, stats, facets })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load calls", calls: [], total: 0 },
      { status: 500 },
    )
  }
}

/**
 * Place an outbound call: dials `toNumber` through `trunkId` into `roomName`
 * using LiveKit's CreateSIPParticipant, and records it in the calls table.
 */
async function handlePOST(req: Request) {
  const agent = await currentAgent()
  if (authEnabled && !agent) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 })
  }
  if (!isLiveKitConfigured()) {
    return NextResponse.json({ error: "LiveKit is not configured." }, { status: 400 })
  }
  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 })
  }

  const trunkId = String(body.trunkId ?? "").trim()
  const normalizedToNumber = normalizeDialNumber(String(body.toNumber ?? ""))
  const roomName = String(body.roomName ?? "").trim() || `outbound-${Date.now()}`
  const participantIdentity = String(body.participantIdentity ?? "").trim() || `sip-${Date.now()}`
  const participantName = String(body.participantName ?? "").trim() || "Outbound Caller"
  const fromNumber = String(body.fromNumber ?? "").trim() || undefined
  const customerName = String(body.customerName ?? "").trim() || undefined

  if (!trunkId) {
    return NextResponse.json({ error: "trunkId is required." }, { status: 400 })
  }
  if (!normalizedToNumber.ok) {
    return NextResponse.json({ error: normalizedToNumber.error }, { status: 400 })
  }
  const toNumber = normalizedToNumber.value

  // Record the attempt up front so it shows in the calls table immediately.
  const call = await callsRepo.createCall({
    direction: "outbound",
    status: "created",
    room: roomName,
    participantIdentity,
    trunkId,
    toNumber,
    fromNumber: fromNumber ?? null,
    customerName: customerName ?? null,
    customerPhone: toNumber,
    // Store only the stable agent mapping; the name is resolved by join on read.
    agentId: agent?.id ?? null,
    region: env.LIVEKIT_REGION ?? null,
  })
  await logServerEvent({
    source: "system",
    level: "info",
    event: "call.outbound.created",
    room: roomName,
    participant: participantIdentity,
    callId: String(call.id),
    message: `Outbound call requested to ${toNumber}`,
    raw: { callId: call.id, roomName, participantIdentity, trunkId, toNumber, fromNumber: fromNumber ?? null },
  })

  try {
    const sip = getSipClient()
    const info = await sip.createSipParticipant(trunkId, toNumber, roomName, {
      participantIdentity,
      participantName,
      fromNumber,
      playDialtone: true,
    })
    await callsRepo.upsertCall(
      { sipCallId: info.sipCallId || null, room: roomName, participantIdentity },
      {
        status: "ringing",
        sipCallId: info.sipCallId || null,
        participantId: info.participantId || null,
        participantIdentity: info.participantIdentity || participantIdentity,
      },
    )
    await logServerEvent({
      source: "system",
      level: "info",
      event: "call.outbound.ringing",
      room: roomName,
      participant: info.participantIdentity || participantIdentity,
      callId: String(call.id),
      sipCallId: info.sipCallId || null,
      message: `Outbound call ringing: ${toNumber}`,
      raw: { callId: call.id, participantId: info.participantId, sipCallId: info.sipCallId, roomName },
    })
    return NextResponse.json({
      ok: true,
      call: { ...call, sipCallId: info.sipCallId, participantId: info.participantId, status: "ringing" },
      participant: { participantId: info.participantId, sipCallId: info.sipCallId, roomName },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to place call"
    await callsRepo.upsertCall(
      { room: roomName, participantIdentity },
      { status: "failed", error: message, endedAt: new Date() },
    )
    await logServerEvent({
      source: "system",
      level: "error",
      event: "call.outbound.failed",
      room: roomName,
      participant: participantIdentity,
      callId: String(call.id),
      message,
      raw: { callId: call.id, roomName, participantIdentity, trunkId, toNumber, error: message },
    })
    return NextResponse.json({ error: message }, { status: 502 })
  }
}

export const GET = withApiLogging("api.calls.list", handleGET)
export const POST = withApiLogging("api.calls.create", handlePOST)
