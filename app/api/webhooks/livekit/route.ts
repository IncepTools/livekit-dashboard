import { NextResponse } from "next/server"
import { getWebhookReceiver, isLiveKitConfigured } from "@/lib/livekit-server"
import { recordEvent, upsertCall } from "@/lib/db/repo"
import type { EventLevel } from "@/lib/db/models/webhook-event"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

function levelFor(event: string): EventLevel {
  const e = event.toLowerCase()
  if (e.includes("error") || e.includes("failed") || e.includes("disconnect")) return "error"
  if (e.includes("finished") || e.includes("left") || e.includes("aborted") || e.includes("deleted")) return "warn"
  return "info"
}

function attr(attrs: Record<string, string>, ...keys: string[]): string | null {
  for (const k of keys) {
    const v = attrs[k]
    if (v) return v
  }
  return null
}

/**
 * LiveKit webhook receiver. Configure your LiveKit project to POST events here
 * (Content-Type: application/webhook+json). The JWT in the Authorization header
 * is validated against your API key/secret.
 */
async function handlePOST(req: Request) {
  if (!isLiveKitConfigured()) {
    return NextResponse.json({ error: "LiveKit is not configured." }, { status: 400 })
  }
  let ev: Awaited<ReturnType<ReturnType<typeof getWebhookReceiver>["receive"]>>
  try {
    const auth = req.headers.get("authorization") ?? ""
    const body = await req.text()
    ev = await getWebhookReceiver().receive(body, auth)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid webhook" },
      { status: 401 },
    )
  }

  try {
    const event = ev.event ?? "unknown"
    const room = ev.room?.name ?? null
    const participant = ev.participant?.identity ?? null
    const attrs = (ev.participant?.attributes ?? {}) as Record<string, string>
    const sipCallId = attr(attrs, "sip.callID", "sip.callId", "sip.call_id")
    const trunkId = attr(attrs, "sip.trunkID", "sip.trunkId", "sip.trunk_id")
    const fromNumber = attr(attrs, "sip.phoneNumber", "sip.from", "sip.callFrom", "sip.call.from")
    const toNumber = attr(attrs, "sip.trunkPhoneNumber", "sip.to", "sip.callTo", "sip.call.to")
    // ParticipantInfo_Kind.SIP === 3
    const isSip = Boolean(sipCallId) || (ev.participant as { kind?: number } | undefined)?.kind === 3
    const ts = Number(ev.createdAt ?? Math.floor(Date.now() / 1000))

    await recordEvent({
      id: ev.id ?? crypto.randomUUID(),
      ts,
      source: isSip ? "sip" : "livekit",
      level: levelFor(event),
      event,
      room,
      participant,
      callId: sipCallId,
      sipCallId,
      raw: ev,
    })

    // Maintain the calls table for SIP lifecycle events.
    if (isSip && room) {
      const match = { sipCallId, room, participantIdentity: participant }
      if (event === "participant_joined") {
        await upsertCall(match, {
          status: "active",
          answeredAt: new Date(ts * 1000),
          participantId: ev.participant?.sid ?? null,
          participantIdentity: participant,
          sipCallId,
          trunkId,
          fromNumber,
          toNumber,
          metadata: attrs,
        })
      } else if (event === "participant_left") {
        const { Call } = await import("@/lib/db")
        const existing = sipCallId
          ? await Call.findOne({ where: { sipCallId } })
          : await Call.findOne({ where: { room, participantIdentity: participant }, order: [["created_at", "DESC"]] })
        const answered = existing?.get("answeredAt") as Date | null
        const startMs = answered ? new Date(answered).getTime() : ts * 1000
        await upsertCall(match, {
          status: "completed",
          endedAt: new Date(ts * 1000),
          durationSec: Math.max(0, Math.round((ts * 1000 - startMs) / 1000)),
        })
      }
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to store webhook" },
      { status: 500 },
    )
  }
}

export async function GET() {
  return NextResponse.json({
    info: "POST LiveKit webhook events here. Set Content-Type: application/webhook+json.",
  })
}

export const POST = withApiLogging("api.webhooks.livekit", handlePOST)
