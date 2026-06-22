import { NextResponse } from "next/server"
import { isLiveKitConfigured } from "@/lib/livekit-server"
import { recordEvent } from "@/lib/db/repo"
import type { EventLevel } from "@/lib/db/models/webhook-event"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * Flexible webhook endpoint for your SIP provider's own call events
 * (Twilio/Telnyx/etc. status callbacks). Accepts JSON and stores it as
 * source = "sip". Send at least { event }, optionally
 * { level, room, participant, ts, callId }.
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

  try {
    const lvl = String(body.level ?? "").toLowerCase()
    const level: EventLevel = lvl === "error" ? "error" : lvl === "warn" ? "warn" : "info"
    await recordEvent({
      id: (body.id as string) || crypto.randomUUID(),
      ts: typeof body.ts === "number" ? (body.ts as number) : Math.floor(Date.now() / 1000),
      source: "sip",
      level,
      event: String(body.event ?? "sip.event"),
      room: (body.room as string) ?? null,
      participant: (body.participant as string) ?? null,
      callId: (body.callId as string) ?? null,
      sipCallId: (body.sipCallId as string) ?? (body.callId as string) ?? null,
      raw: body,
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to store SIP webhook" }, { status: 500 })
  }
}

export async function GET() {
  return NextResponse.json({ info: "POST SIP provider events here as JSON: {event, level?, room?, participant?, ts?, callId?}" })
}

export const POST = withApiLogging("api.webhooks.sip", handlePOST)
