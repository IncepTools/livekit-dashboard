import { NextResponse } from "next/server"
import { getWebhookReceiver, isLiveKitConfigured } from "@/lib/livekit-server"
import { insertLog, type LogRow, noteRoomStarted, noteRoomFinished, noteParticipantJoin, noteParticipantLeave } from "@/lib/logs-db"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * LiveKit webhook receiver.
 * Configure your LiveKit project to POST events to this URL with
 * Content-Type: application/webhook+json
 *
 * The body is a signed JWT (Authorization header) plus a JSON payload.
 * We use WebhookReceiver to validate the signature against your API key+secret.
 */
export async function POST(req: Request) {
  if (!isLiveKitConfigured()) {
    return NextResponse.json({ error: "LiveKit is not configured." }, { status: 400 })
  }
  try {
    const auth = req.headers.get("authorization") ?? ""
    const body = await req.text()
    const receiver = getWebhookReceiver()
    const ev = await receiver.receive(body, auth)
    // Derive a coarse level from the event string
    const name = ev.event ?? "unknown"
    const lower = String(name).toLowerCase()
    const level: LogRow["level"] = lower.includes("error") || lower.includes("failed") || lower.includes("disconnect")
      ? "error"
      : (lower.includes("finished") || lower.includes("left") || lower.includes("aborted") || lower.includes("deleted"))
        ? "warn"
        : "info"

    const row = {
      id: ev.id ?? crypto.randomUUID(),
      ts: Number(ev.createdAt ?? Math.floor(Date.now() / 1000)),
      source: "livekit",
      level,
      event: name,
      room: ev.room?.name,
      participant: ev.participant?.identity,
      raw: ev,
    } as const
    insertLog(row)

    // Maintain lightweight call/session analytics
    const room = row.room
    switch (name) {
      case "room_started":
        if (room) noteRoomStarted(room, row.ts)
        break
      case "room_finished":
        if (room) noteRoomFinished(room, row.ts)
        break
      case "participant_joined":
        if (room) noteParticipantJoin(room, row.ts)
        break
      case "participant_left":
        if (room) noteParticipantLeave(room)
        break
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid webhook" },
      { status: 401 },
    )
  }
}

export async function GET() {
  return NextResponse.json({
    info: "POST LiveKit webhook events here. Set Content-Type: application/webhook+json.",
  })
}
