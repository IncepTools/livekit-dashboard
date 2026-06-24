/**
 * Webhook-free call reconciliation.
 *
 * Polls LiveKit's room/participant API and keeps the calls table in sync with
 * live SIP participants — so call connectivity is captured in full detail even
 * when webhooks are not configured. Webhooks (when present) still update the
 * same rows; this reconciler is the fallback / source of truth from polling.
 */

import { getRoomService, isLiveKitConfigured } from "@/lib/livekit-server"
import { upsertCall, findOpenCalls, findCallByMatch, findLatestCallByRoom, markCallEnded } from "@/lib/db/repo"
import { drainCallRoom, RING_TIMEOUT_MS, AGENT_ALONE_GRACE_MS, EMPTY_ROOM_GRACE_MS } from "@/lib/call-lifecycle"
import { resolveAgentByIdentity } from "@/lib/agent-registry"
import type { CallDirection } from "@/lib/db/models/call"

// ParticipantInfo_Kind.SIP === 3
function isSipIdentity(value?: string | null): boolean {
  return Boolean(value && /^sip[_-]/i.test(value))
}

function isSipParticipant(p: { kind?: number; identity?: string; attributes?: Record<string, string> }): boolean {
  return p.kind === 3 || isSipIdentity(p.identity) || Boolean(attr(p.attributes ?? {}, "sip.callID", "sip.callId", "sip.call_id", "sipCallId", "sipCallID"))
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

function normalizedSipCallStatus(attrs: Record<string, string>): string | null {
  const value = attr(attrs, "sip.callStatus", "sip.call_status", "sipCallStatus", "callStatus")
  return value ? value.trim().toLowerCase().replace(/[\s-]+/g, "_") : null
}

function isAnsweredSipCallStatus(status: string | null): boolean {
  return Boolean(status && ["active", "answered", "connected", "in_progress", "bridged"].includes(status))
}

function joinedMs(p: { joinedAt?: unknown }): number {
  const raw = typeof p.joinedAt === "number" || typeof p.joinedAt === "string" ? Number(p.joinedAt) : NaN
  return Number.isFinite(raw) && raw > 0 ? raw * 1000 : Date.now()
}

// LiveKit Room.creationTime is epoch seconds (bigint over the wire).
function roomCreatedMs(room: { creationTime?: unknown }): number | null {
  const raw = Number(room.creationTime)
  return Number.isFinite(raw) && raw > 0 ? raw * 1000 : null
}

function lifecycleMetadata(input: Record<string, unknown>) {
  const lifecycle: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined && value !== null && value !== "") lifecycle[key] = value
  }
  return Object.keys(lifecycle).length ? { lifecycle } : {}
}

function dateMs(value: unknown): number | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.getTime()
  if (typeof value === "string" && value.trim()) {
    const ms = new Date(value).getTime()
    return Number.isNaN(ms) ? null : ms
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
    const isSip = (p: { kind?: number; identity?: string; attributes?: Record<string, string> }) =>
      isSipParticipant({ kind: p.kind, identity: p.identity, attributes: (p.attributes ?? {}) as Record<string, string> })
    const agents = participants
      .filter((p) => !isSip({ kind: (p as { kind?: number }).kind, identity: p.identity, attributes: (p.attributes ?? {}) as Record<string, string> }))
      .sort((a, b) => joinedMs(a) - joinedMs(b))
    const sipParticipants = participants
      .filter((p) => isSip({ kind: (p as { kind?: number }).kind, identity: p.identity, attributes: (p.attributes ?? {}) as Record<string, string> }))
    const firstAgent = agents[0]
    const firstAgentJoinedMs = firstAgent ? joinedMs(firstAgent) : null
    const createdMs = roomCreatedMs(room as { creationTime?: unknown })

    // Prune wasted rooms before reconciling SIP detail.
    if (participants.length === 0) {
      // Empty room lingering past the grace window — delete it.
      if (createdMs !== null && Date.now() - createdMs > EMPTY_ROOM_GRACE_MS) {
        await drainCallRoom({ room: room.name, reason: "empty_room_cleanup" })
      }
      continue
    }
    if (sipParticipants.length === 0) {
      // Only agents present (no customer/SIP leg) — cut once past the grace
      // window so an agent who went live before the customer doesn't hold a room.
      const aloneMs = firstAgentJoinedMs ? Date.now() - firstAgentJoinedMs : createdMs ? Date.now() - createdMs : 0
      if (aloneMs > AGENT_ALONE_GRACE_MS) {
        const openCall = await findLatestCallByRoom(room.name, { openOnly: true }) as { id: number; sipCallId: string | null } | null
        if (openCall) await markCallEnded(openCall.id, "dropped", "no_customer")
        await drainCallRoom({ room: room.name, callId: openCall?.id ?? null, sipCallId: openCall?.sipCallId ?? null, reason: "agent_alone_no_customer" })
      }
      continue
    }

    for (const p of sipParticipants) {
      const attrs = (p.attributes ?? {}) as Record<string, string>

      const sipCallId = attr(attrs, "sip.callID", "sip.callId", "sip.call_id", "sipCallId", "sipCallID")
      const trunkId = attr(attrs, "sip.trunkID", "sip.trunkId", "sip.trunk_id", "sipTrunkId", "sipTrunkID")
      const fromNumber = attr(attrs, "sip.phoneNumber", "sip.from", "sip.callFrom", "sip.call.from", "sipPhoneNumber")
      const toNumber = attr(attrs, "sip.trunkPhoneNumber", "sip.to", "sip.callTo", "sip.call.to", "sipTrunkPhoneNumber")
      const sipCallStatus = normalizedSipCallStatus(attrs)
      const identity = p.identity || null
      liveKeys.add(key(sipCallId, room.name, identity))
      const existing = await findCallByMatch({ sipCallId, room: room.name, participantIdentity: identity })
      const direction = (existing?.direction === "outbound" || existing?.direction === "inbound" ? existing.direction : "inbound") as CallDirection

      // Connectivity detail captured from live participant state.
      const tracks = (p.tracks ?? []).map((tr) => ({
        type: tr.type,
        source: tr.source,
        muted: tr.muted,
        mime: tr.mimeType,
      }))
      const sipJoinedMs = joinedMs(p)
      const existingStartedMs = dateMs(existing?.startedAt)
      const startedAt = new Date(existingStartedMs === null ? sipJoinedMs : Math.min(existingStartedMs, sipJoinedMs))
      const existingAnsweredMs = dateMs(existing?.answeredAt)
      const staleInboundAnswer = direction === "inbound"
        && existingAnsweredMs !== null
        && existingAnsweredMs <= startedAt.getTime()
      const answeredMs = direction === "outbound"
        ? (existingAnsweredMs ?? (isAnsweredSipCallStatus(sipCallStatus) ? Date.now() : null))
        : firstAgentJoinedMs ?? (staleInboundAnswer ? null : existingAnsweredMs)
      const isAnswered = answeredMs !== null
      const mappedAgent = firstAgent ? await resolveAgentByIdentity(firstAgent.identity, firstAgent.name) : null

      await upsertCall(
        { sipCallId, room: room.name, participantIdentity: identity },
        {
          status: isAnswered ? "active" : "ringing",
          startedAt,
          answeredAt: answeredMs ? new Date(answeredMs) : null,
          participantId: p.sid || null,
          participantIdentity: identity,
          sipCallId,
          trunkId,
          fromNumber,
          toNumber,
          ...(mappedAgent ? { agentId: mappedAgent.uuid } : {}),
          metadata: {
            state: p.state,
            kind: (p as { kind?: number }).kind,
            sipCallStatus,
            trackCount: tracks.length,
            tracks,
            attributes: attrs,
            ...lifecycleMetadata({
              callerJoinedAt: new Date(sipJoinedMs).toISOString(),
              sipJoinedAt: new Date(sipJoinedMs).toISOString(),
              outboundDialStartedAt: direction === "outbound" ? new Date(sipJoinedMs).toISOString() : undefined,
              agentJoinedAt: firstAgentJoinedMs ? new Date(firstAgentJoinedMs).toISOString() : undefined,
              answeredAt: answeredMs ? new Date(answeredMs).toISOString() : undefined,
              pickupDelaySec: answeredMs ? Math.max(0, Math.round((answeredMs - sipJoinedMs) / 1000)) : undefined,
            }),
            ...(firstAgent ? { agentParticipant: {
              identity: firstAgent.identity,
              sid: firstAgent.sid,
              name: mappedAgent?.name ?? firstAgent.name ?? null,
              joinedAt: firstAgentJoinedMs ? new Date(firstAgentJoinedMs).toISOString() : undefined,
            } } : {}),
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
