/**
 * Webhook-free call reconciliation.
 *
 * Polls LiveKit's room/participant API and keeps the calls table in sync with
 * live SIP participants — so call connectivity is captured in full detail even
 * when webhooks are not configured. Webhooks (when present) still update the
 * same rows; this reconciler is the fallback / source of truth from polling.
 */

import { getRoomService, isLiveKitConfigured } from "@/lib/livekit-server"
import { upsertCall, findOpenCalls, markCallEnded } from "@/lib/db/repo"
import { drainCallRoom } from "@/lib/call-lifecycle"

// Grace period before an unanswered outbound attempt is marked no_answer.
const RING_TIMEOUT_MS = 90_000

// ParticipantInfo_Kind.SIP === 3
function isSipParticipant(p: { kind?: number; attributes?: Record<string, string> }): boolean {
  return p.kind === 3 || Boolean(attr(p.attributes ?? {}, "sip.callID", "sip.callId", "sip.call_id", "sipCallId", "sipCallID"))
}

function key(sipCallId: string | null, room: string | null, identity: string | null): string {
  return sipCallId ? `c:${sipCallId}` : `r:${room}|${identity}`
}

function attr(attrs: Record<string, string>, ...keys: string[]): string | null {
  for (const k of keys) {
    const v = attrs[k]
    if (v) return v
  }
  return null
}

export async function reconcileCalls(): Promise<void> {
  if (!isLiveKitConfigured()) return
  const svc = getRoomService()
  const rooms = await svc.listRooms()

  const liveKeys = new Set<string>()

  for (const room of rooms) {
    let participants: Awaited<ReturnType<typeof svc.listParticipants>>
    try {
      participants = await svc.listParticipants(room.name)
    } catch {
      continue
    }
    for (const p of participants) {
      const attrs = (p.attributes ?? {}) as Record<string, string>
      if (!isSipParticipant({ kind: (p as { kind?: number }).kind, attributes: attrs })) continue

      const sipCallId = attr(attrs, "sip.callID", "sip.callId", "sip.call_id", "sipCallId", "sipCallID")
      const trunkId = attr(attrs, "sip.trunkID", "sip.trunkId", "sip.trunk_id", "sipTrunkId", "sipTrunkID")
      const fromNumber = attr(attrs, "sip.phoneNumber", "sip.from", "sip.callFrom", "sip.call.from", "sipPhoneNumber")
      const toNumber = attr(attrs, "sip.trunkPhoneNumber", "sip.to", "sip.callTo", "sip.call.to", "sipTrunkPhoneNumber")
      const identity = p.identity || null
      liveKeys.add(key(sipCallId, room.name, identity))

      // Connectivity detail captured from live participant state.
      const tracks = (p.tracks ?? []).map((tr) => ({
        type: tr.type,
        source: tr.source,
        muted: tr.muted,
        mime: tr.mimeType,
      }))
      const joinedMs = p.joinedAt ? Number(p.joinedAt) * 1000 : Date.now()

      await upsertCall(
        { sipCallId, room: room.name, participantIdentity: identity },
        {
          status: "active",
          answeredAt: new Date(joinedMs),
          participantId: p.sid || null,
          participantIdentity: identity,
          sipCallId,
          trunkId,
          fromNumber,
          toNumber,
          metadata: {
            state: p.state,
            kind: (p as { kind?: number }).kind,
            trackCount: tracks.length,
            tracks,
            attributes: attrs,
          },
        },
      )
    }
  }

  // Close calls that are no longer present among live participants.
  const open = await findOpenCalls()
  for (const c of open) {
    const k = key(c.sipCallId ?? null, c.room ?? null, c.participantIdentity ?? null)
    if (liveKeys.has(k)) continue
    if (c.status === "active") {
      await markCallEnded(c.id, "completed", "participant_gone")
      if (c.room) await drainCallRoom({ room: c.room, callId: c.id, sipCallId: c.sipCallId ?? null, reason: "participant_gone" })
    } else {
      // created/ringing and never seen live — only expire after the ring timeout.
      const createdAt = (c as typeof c & { createdAt?: Date | string }).createdAt
      const age = Date.now() - new Date(c.startedAt || createdAt || Date.now()).getTime()
      if (age > RING_TIMEOUT_MS) {
        await markCallEnded(c.id, "no_answer", "ring_timeout")
        if (c.room) await drainCallRoom({ room: c.room, callId: c.id, sipCallId: c.sipCallId ?? null, reason: "ring_timeout" })
      }
    }
  }
}
