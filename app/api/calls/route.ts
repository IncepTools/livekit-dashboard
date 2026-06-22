import { NextResponse } from "next/server"
import { isLiveKitConfigured, getSipClient } from "@/lib/livekit-server"
import { listCalls, createCall, upsertCall } from "@/lib/db/repo"
import { logServerEvent, withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

async function handleGET(req: Request) {
  const url = new URL(req.url)
  const num = (k: string, d: number) => {
    const v = Number(url.searchParams.get(k))
    return Number.isFinite(v) && v > 0 ? v : d
  }
  try {
    const result = await listCalls({
      page: num("page", 1),
      pageSize: num("pageSize", 50),
      direction: url.searchParams.get("direction"),
      status: url.searchParams.get("status"),
      q: url.searchParams.get("q"),
    })
    return NextResponse.json(result)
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
  const toNumber = String(body.toNumber ?? "").trim()
  const roomName = String(body.roomName ?? "").trim() || `outbound-${Date.now()}`
  const participantIdentity = String(body.participantIdentity ?? "").trim() || `sip-${Date.now()}`
  const participantName = String(body.participantName ?? "").trim() || "Outbound Caller"
  const fromNumber = String(body.fromNumber ?? "").trim() || undefined

  if (!trunkId || !toNumber) {
    return NextResponse.json({ error: "trunkId and toNumber are required." }, { status: 400 })
  }

  // Record the attempt up front so it shows in the calls table immediately.
  const call = await createCall({
    direction: "outbound",
    status: "created",
    room: roomName,
    participantIdentity,
    trunkId,
    toNumber,
    fromNumber: fromNumber ?? null,
    region: process.env.LIVEKIT_REGION ?? null,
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
    await upsertCall(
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
    await upsertCall(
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
