import { NextResponse } from "next/server"
import { getWebhookReceiver, isLiveKitConfigured } from "@/lib/livekit-server"
import { normalizeCallWebhook, parseMaybeJson } from "@/lib/call-crm"
import { mergeCallData, recordEvent } from "@/lib/db/repo"
import type { EventLevel } from "@/lib/db/models/webhook-event"
import type { CallDirection } from "@/lib/db/models/call"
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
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
    const sipCallId = attr(attrs, "sip.callID", "sip.callId", "sip.call_id", "sipCallId", "sipCallID")
    const trunkId = attr(attrs, "sip.trunkID", "sip.trunkId", "sip.trunk_id", "sipTrunkId", "sipTrunkID")
    // sip.phoneNumber is always the REMOTE party; sip.trunkPhoneNumber is our own
    // trunk number. Which one is "from" vs "to" depends on direction (resolved below).
    const remoteNumber = attr(attrs, "sip.phoneNumber", "sip.callFrom", "sip.call.from", "sipPhoneNumber")
    const trunkNumber = attr(attrs, "sip.trunkPhoneNumber", "sip.callTo", "sip.call.to", "sipTrunkPhoneNumber")
    // ParticipantInfo_Kind.SIP === 3
    const isSip = Boolean(sipCallId) || (ev.participant as { kind?: number } | undefined)?.kind === 3
    const ts = Number(ev.createdAt ?? Math.floor(Date.now() / 1000))
    const roomMetadata = parseMaybeJson((ev.room as { metadata?: string } | undefined)?.metadata)
    const participantMetadata = parseMaybeJson((ev.participant as { metadata?: string } | undefined)?.metadata)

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
      const { Call } = await import("@/lib/db")
      // Resolve the call first so we know its direction before mapping numbers.
      const existing = sipCallId
        ? await Call.findOne({ where: { sipCallId } })
        : await Call.findOne({ where: { room, participantIdentity: participant }, order: [["created_at", "DESC"]] })
      const direction: CallDirection = (existing?.get("direction") as CallDirection) ?? "inbound"
      // Outbound: we dial the remote party, so to = remote, from = our trunk.
      // Inbound: the remote party dials our trunk, so from = remote, to = trunk.
      const fromNumber = direction === "outbound" ? trunkNumber : remoteNumber
      const toNumber = direction === "outbound" ? remoteNumber : trunkNumber

      const webhookData = {
        ...(isRecord(roomMetadata) ? roomMetadata : {}),
        ...(isRecord(participantMetadata) ? participantMetadata : {}),
        event,
        direction,
        room,
        participant,
        participantIdentity: participant,
        participantId: ev.participant?.sid ?? null,
        sipCallId,
        trunkId,
        fromNumber,
        toNumber,
        attributes: attrs,
      }
      const normalized = normalizeCallWebhook(webhookData, {
        direction,
        room,
        participantIdentity: participant,
        participantId: ev.participant?.sid ?? null,
        sipCallId,
        trunkId,
        fromNumber,
        toNumber,
      })
      const match = normalized.match
      if (event === "participant_joined") {
        await mergeCallData(match, {
          ...normalized.patch,
          direction,
          status: "active",
          answeredAt: new Date(ts * 1000),
          participantId: ev.participant?.sid ?? null,
          participantIdentity: participant,
          sipCallId,
          trunkId,
          fromNumber,
          toNumber,
          metadata: {
            ...(isRecord(normalized.patch.metadata) ? normalized.patch.metadata : {}),
            attributes: attrs,
          },
        })
      } else if (event === "participant_left") {
        const answered = existing?.get("answeredAt") as Date | null
        const startMs = answered ? new Date(answered).getTime() : ts * 1000
        await mergeCallData(match, {
          ...normalized.patch,
          status: "completed",
          endedAt: new Date(ts * 1000),
          durationSec: Math.max(0, Math.round((ts * 1000 - startMs) / 1000)),
        })
      } else {
        await mergeCallData(match, normalized.patch)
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
