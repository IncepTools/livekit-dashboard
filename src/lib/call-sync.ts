/**
 * Webhook-free call reconciliation.
 *
 * Polls LiveKit's room/participant API and keeps the calls table in sync with
 * live SIP participants — so call connectivity is captured in full detail even
 * when webhooks are not configured. Webhooks (when present) still update the
 * same rows; this reconciler is the fallback / source of truth from polling.
 *
 * `CallReconciler` runs one pass in named phases:
 *   1. per room: prune empty / agent-alone rooms, else sync each SIP leg.
 *   2. close calls no longer present among live participants.
 */

import type { RoomServiceClient } from "livekit-server-sdk"
import { getRoomService, isLiveKitConfigured } from "@/lib/livekit-server"
import { callsRepo } from "@/lib/db/repo"
import { drainCallRoom, RING_TIMEOUT_MS, AGENT_ALONE_GRACE_MS, EMPTY_ROOM_GRACE_MS } from "@/lib/call-lifecycle"
import {
  attr,
  isAnsweredSipCallStatus,
  isSipParticipant,
  normalizedSipCallStatus,
  SIP_CALL_ID_KEYS,
  SIP_TRUNK_ID_KEYS,
} from "@/lib/livekit/participant"
import { lifecycleMetadata } from "@/lib/livekit/lifecycle"
import { resolveAgentByIdentity } from "@/lib/agent-registry"
import { logServerEvent } from "@/lib/server-logger"
import type { CallDirection } from "@/lib/db/models/call"

type Room = Awaited<ReturnType<RoomServiceClient["listRooms"]>>[number]
type Participant = Awaited<ReturnType<RoomServiceClient["listParticipants"]>>[number]

// The reconciler reads numbers under a couple of extra spellings the live
// participant state can carry that the webhook does not (sip.from / sip.to).
const SIP_FROM_KEYS = ["sip.phoneNumber", "sip.from", "sip.callFrom", "sip.call.from", "sipPhoneNumber"] as const
const SIP_TO_KEYS = ["sip.trunkPhoneNumber", "sip.to", "sip.callTo", "sip.call.to", "sipTrunkPhoneNumber"] as const

function key(sipCallId: string | null, room: string | null, identity: string | null): string {
  return sipCallId ? `c:${sipCallId}` : `r:${room}|${identity}`
}

/**
 * Participant join time in ms from the SDK's `joinedAt` (epoch seconds, sent as
 * an int64 — i.e. a *bigint* over the wire, which `typeof … === "number"` does
 * NOT match). Returns null when unavailable so callers never invent a time:
 * stamping Date.now() here would overwrite the accurate webhook-set timestamps
 * on every poll and collapse the call durations.
 */
function participantJoinedMs(p: { joinedAt?: unknown }): number | null {
  const sec = Number(p.joinedAt)
  return Number.isFinite(sec) && sec > 0 ? sec * 1000 : null
}

// LiveKit Room.creationTime is epoch seconds (bigint over the wire).
function roomCreatedMs(room: { creationTime?: unknown }): number | null {
  const raw = Number(room.creationTime)
  return Number.isFinite(raw) && raw > 0 ? raw * 1000 : null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function rec(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {}
}

function hasAgentJoined(call: Record<string, unknown> | null): boolean {
  if (!call) return false
  const metadata = rec(call.metadata)
  const lifecycle = rec(metadata.lifecycle)
  const agentParticipant = rec(metadata.agentParticipant)
  return Boolean(lifecycle.agentJoinedAt || agentParticipant.identity || call.agentDurationSec)
}

function isOpenStatus(value: unknown): boolean {
  return value === "created" || value === "ringing" || value === "active"
}

function dateMs(value: unknown): number | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.getTime()
  if (typeof value === "string" && value.trim()) {
    const ms = new Date(value).getTime()
    return Number.isNaN(ms) ? null : ms
  }
  return null
}

function isSip(p: Participant): boolean {
  return isSipParticipant({ kind: (p as { kind?: number }).kind, identity: p.identity, attributes: (p.attributes ?? {}) as Record<string, string> })
}

class CallReconciler {
  private readonly svc: RoomServiceClient
  private readonly liveKeys = new Set<string>()

  constructor() {
    this.svc = getRoomService()
  }

  async run(): Promise<void> {
    const rooms = await this.svc.listRooms()
    for (const room of rooms) await this.reconcileRoom(room)
    await this.closeVanishedCalls()
  }

  private async reconcileRoom(room: Room): Promise<void> {
    let participants: Participant[]
    try {
      participants = await this.svc.listParticipants(room.name)
    } catch {
      return
    }
    const agents = participants
      .filter((p) => !isSip(p))
      .sort((a, b) => (participantJoinedMs(a) ?? Number.MAX_SAFE_INTEGER) - (participantJoinedMs(b) ?? Number.MAX_SAFE_INTEGER))
    const sipParticipants = participants.filter(isSip)
    const firstAgent = agents[0]
    const firstAgentJoinedMs = firstAgent ? participantJoinedMs(firstAgent) : null
    const createdMs = roomCreatedMs(room as { creationTime?: unknown })

    // Prune wasted rooms before reconciling SIP detail.
    if (participants.length === 0) {
      await this.pruneEmptyRoom(room.name, createdMs)
      return
    }
    if (sipParticipants.length === 0) {
      await this.pruneAgentAloneRoom(room.name, firstAgentJoinedMs, createdMs)
      return
    }

    for (const p of sipParticipants) {
      await this.syncSipLeg(room.name, p, agents, firstAgent, firstAgentJoinedMs)
    }
  }

  /** Empty room lingering past the grace window — delete it. */
  private async pruneEmptyRoom(room: string, createdMs: number | null): Promise<void> {
    if (createdMs !== null && Date.now() - createdMs > EMPTY_ROOM_GRACE_MS) {
      await drainCallRoom({ room, reason: "empty_room_cleanup" })
    }
  }

  /**
   * Only agents present (no customer/SIP leg) — cut once past the grace window
   * so an agent who went live before the customer doesn't hold a room.
   */
  private async pruneAgentAloneRoom(room: string, firstAgentJoinedMs: number | null, createdMs: number | null): Promise<void> {
    const aloneMs = firstAgentJoinedMs ? Date.now() - firstAgentJoinedMs : createdMs ? Date.now() - createdMs : 0
    if (aloneMs <= AGENT_ALONE_GRACE_MS) return
    const openCall = await callsRepo.findLatestCallByRoom(room, { openOnly: true }) as { id: number; sipCallId: string | null } | null
    if (openCall) await callsRepo.markCallEnded(openCall.id, "dropped", "no_customer")
    await drainCallRoom({ room, callId: openCall?.id ?? null, sipCallId: openCall?.sipCallId ?? null, reason: "agent_alone_no_customer" })
  }

  /** Capture/refresh a single SIP leg's connectivity detail from live state. */
  private async syncSipLeg(
    room: string,
    p: Participant,
    agents: Participant[],
    firstAgent: Participant | undefined,
    firstAgentJoinedMs: number | null,
  ): Promise<void> {
    const attrs = (p.attributes ?? {}) as Record<string, string>

    const sipCallId = attr(attrs, ...SIP_CALL_ID_KEYS)
    const trunkId = attr(attrs, ...SIP_TRUNK_ID_KEYS)
    const fromNumber = attr(attrs, ...SIP_FROM_KEYS)
    const toNumber = attr(attrs, ...SIP_TO_KEYS)
    const sipCallStatus = normalizedSipCallStatus(attrs)
    const identity = p.identity || null
    this.liveKeys.add(key(sipCallId, room, identity))
    const existing = await callsRepo.findCallByMatch({ sipCallId, room, participantIdentity: identity })
    const direction = (existing?.direction === "outbound" || existing?.direction === "inbound" ? existing.direction : "inbound") as CallDirection

    // Agent left before the SIP leg on an open, agent-answered call -> dropped.
    if (agents.length === 0 && existing && isOpenStatus(existing.status) && hasAgentJoined(existing)) {
      const reason = "agent_left_before_sip"
      await callsRepo.markCallEnded(Number(existing.id), "dropped", reason, "Agent left before SIP participant.")
      await logServerEvent({
        source: "system",
        level: "error",
        event: "call.lifecycle.ended",
        room,
        callId: String(existing.id),
        sipCallId,
        message: "Call cut because the agent left before the SIP participant",
        raw: { direction, reason, terminalStatus: "dropped", participantKind: "agent", reconciled: true },
      })
      await drainCallRoom({ room, callId: Number(existing.id), sipCallId, reason })
      return
    }

    const tracks = (p.tracks ?? []).map((tr) => ({
      type: tr.type,
      source: tr.source,
      muted: tr.muted,
      mime: tr.mimeType,
    }))
    const sipJoinedMs = participantJoinedMs(p)
    const existingStartedMs = dateMs(existing?.startedAt)
    // Earliest known start wins; never regress to a later poll time.
    const startCandidates = [existingStartedMs, sipJoinedMs].filter((v): v is number => v !== null)
    const startedMs = startCandidates.length ? Math.min(...startCandidates) : Date.now()
    const startedAt = new Date(startedMs)
    const existingAnsweredMs = dateMs(existing?.answeredAt)
    const staleInboundAnswer = direction === "inbound"
      && existingAnsweredMs !== null
      && existingAnsweredMs <= startedMs
    // Keep the existing (webhook-set) answer; only derive a fresh one when there
    // is none yet or the stored one is stale. Inbound is answered when the agent
    // joins; outbound when the callee's SIP leg reports active.
    const answeredMs = direction === "outbound"
      ? (existingAnsweredMs ?? (isAnsweredSipCallStatus(sipCallStatus) ? Date.now() : null))
      : staleInboundAnswer
        ? firstAgentJoinedMs
        : (existingAnsweredMs ?? firstAgentJoinedMs)
    const isAnswered = answeredMs !== null
    const mappedAgent = firstAgent ? await resolveAgentByIdentity(firstAgent.identity, firstAgent.name) : null

    await callsRepo.upsertCall(
      { sipCallId, room, participantIdentity: identity },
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
            callerJoinedAt: sipJoinedMs !== null ? new Date(sipJoinedMs).toISOString() : undefined,
            sipJoinedAt: sipJoinedMs !== null ? new Date(sipJoinedMs).toISOString() : undefined,
            outboundDialStartedAt: direction === "outbound" && sipJoinedMs !== null ? new Date(sipJoinedMs).toISOString() : undefined,
            agentJoinedAt: firstAgentJoinedMs !== null ? new Date(firstAgentJoinedMs).toISOString() : undefined,
            answeredAt: answeredMs !== null ? new Date(answeredMs).toISOString() : undefined,
            pickupDelaySec: answeredMs !== null ? Math.max(0, Math.round((answeredMs - startedMs) / 1000)) : undefined,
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

  /** Close calls that are no longer present among live participants. */
  private async closeVanishedCalls(): Promise<void> {
    const open = await callsRepo.findOpenCalls()
    for (const c of open) {
      const k = key(c.sipCallId ?? null, c.room ?? null, c.participantIdentity ?? null)
      if (this.liveKeys.has(k)) continue
      if (c.status === "active") {
        await callsRepo.markCallEnded(c.id, "completed", "participant_gone")
        if (c.room) await drainCallRoom({ room: c.room, callId: c.id, sipCallId: c.sipCallId ?? null, reason: "participant_gone" })
      } else {
        // created/ringing and never seen live — only expire after the ring timeout.
        const createdAt = (c as typeof c & { createdAt?: Date | string }).createdAt
        const age = Date.now() - new Date(c.startedAt || createdAt || Date.now()).getTime()
        if (age > RING_TIMEOUT_MS) {
          await callsRepo.markCallEnded(c.id, "no_answer", "ring_timeout")
          if (c.room) await drainCallRoom({ room: c.room, callId: c.id, sipCallId: c.sipCallId ?? null, reason: "ring_timeout" })
        }
      }
    }
  }
}

export async function reconcileCalls(): Promise<void> {
  if (!isLiveKitConfigured()) return
  await new CallReconciler().run()
}
