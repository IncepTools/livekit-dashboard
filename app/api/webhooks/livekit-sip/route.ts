import { NextResponse } from "next/server"
import { isLiveKitConfigured } from "@/lib/livekit-server"
import { insertLog, type LogRow } from "@/lib/logs-db"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * Optional webhook endpoint for LiveKit SIP-related events.
 * Accepts JSON bodies and records them with source = "sip".
 * This is flexible by design since SIP providers vary; send at least { event }
 * and optionally { level, room, participant, ts }.
 */
export async function POST(req: Request) {
  if (!isLiveKitConfigured()) {
    return NextResponse.json({ error: "LiveKit is not configured." }, { status: 400 })
  }
  try {
    const body = await req.json().catch(() => ({} as any))
    const name = String(body.event || "sip.event")
    const lvl = String(body.level || "").toLowerCase()
    const level: LogRow["level"] = lvl === "error" ? "error" : lvl === "warn" ? "warn" : "info"
    const ts = typeof body.ts === "number" ? body.ts : Math.floor(Date.now() / 1000)
    insertLog({
      id: body.id || crypto.randomUUID(),
      ts,
      source: "sip",
      level,
      event: name,
      room: body.room || undefined,
      participant: body.participant || undefined,
      raw: body,
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Bad request" }, { status: 400 })
  }
}

export async function GET() {
  return NextResponse.json({ info: "POST SIP logs here as JSON: {event, level?, room?, participant?, ts?}" })
}

