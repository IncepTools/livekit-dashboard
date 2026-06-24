import { NextResponse } from "next/server"
import { getWebhookReceiver, isLiveKitConfigured } from "@/lib/livekit-server"
import { normalizeCallWebhook, parseMaybeJson } from "@/lib/call-crm"
import { drainCallRoom, isTerminalCallStatus, secondsBetween, terminalStatusForDisconnect } from "@/lib/call-lifecycle"
import { findCallByMatch, findLatestCallByRoom, mergeCallData, recordEvent, type UpsertCallInput } from "@/lib/db/repo"
import type { EventLevel } from "@/lib/db/models/webhook-event"
import type { CallDirection, CallStatus } from "@/lib/db/models/call"
import { withApiLogging } from "@/lib/server-logger"
import { resolveAgentByIdentity, type ResolvedAgent } from "@/lib/agent-registry"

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

function normalizedSipCallStatus(attrs: Record<string, string>): string | null {
  const value = attr(attrs, "sip.callStatus", "sip.call_status", "sipCallStatus", "callStatus")
  return value ? value.trim().toLowerCase().replace(/[\s-]+/g, "_") : null
}

function isAnsweredSipCallStatus(status: string | null): boolean {
  return Boolean(status && ["active", "answered", "connected", "in_progress", "bridged"].includes(status))
}

function isSipIdentity(value: string | null | undefined): boolean {
  return Boolean(value && /^sip[_-]/i.test(value))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function str(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim()
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return null
}

function dateValue(value: unknown): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value
  if (typeof value === "string" && value.trim()) {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

function earliestDate(a: Date | null, b: Date): Date {
  return a && a.getTime() <= b.getTime() ? a : b
}

function lifecycleMetadata(input: Record<string, unknown>) {
  const lifecycle: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined && value !== null && value !== "") lifecycle[key] = value
  }
  return Object.keys(lifecycle).length ? { lifecycle } : {}
}

function callIdOf(call: Record<string, unknown> | null): string | null {
  const id = call?.id
  return id === undefined || id === null ? null : String(id)
}

function directionOf(call: Record<string, unknown> | null, fallback: CallDirection): CallDirection {
  const direction = str(call?.direction)
  return direction === "outbound" || direction === "inbound" ? direction : fallback
}

function matchForCall(
  call: Record<string, unknown> | null,
  fallback: { sipCallId?: string | null; room?: string | null; participantIdentity?: string | null },
) {
  return {
    sipCallId: str(call?.sipCallId) ?? fallback.sipCallId ?? null,
    room: str(call?.room) ?? fallback.room ?? null,
    participantIdentity: str(call?.participantIdentity) ?? fallback.participantIdentity ?? null,
  }
}

function agentPatch(
  patch: Partial<UpsertCallInput> & { direction?: CallDirection },
  participant: string | null,
  participantId: string | null,
  participantName: string | null,
  agent: ResolvedAgent | null,
) {
  const rest = { ...patch }
  delete rest.participantIdentity
  delete rest.participantId
  delete rest.sipCallId
  delete rest.fromNumber
  delete rest.toNumber
  // Store the stable agent uuid (mapped via the agents table), not the raw
  // LiveKit identity. The display name is resolved by join on read, so it is
  // never duplicated onto the call row.
  return {
    ...rest,
    agentId: agent?.uuid ?? patch.agentId,
    metadata: {
      ...(isRecord(patch.metadata) ? patch.metadata : {}),
      agentParticipant: {
        identity: participant,
        sid: participantId,
        name: agent?.name ?? participantName,
      },
    },
  }
}

async function findExistingCall(input: {
  sipCallId: string | null
  room: string | null
  participant: string | null
  allowRoomFallback: boolean
}) {
  const matched = await findCallByMatch({
    sipCallId: input.sipCallId,
    room: input.room,
    participantIdentity: input.participant,
  })
  if (matched || !input.room || !input.allowRoomFallback) return matched
  return (await findLatestCallByRoom(input.room, { openOnly: true })) ?? (await findLatestCallByRoom(input.room))
}

async function recordLifecycle(input: {
  event: string
  ts: number
  level?: EventLevel
  room?: string | null
  participant?: string | null
  call?: Record<string, unknown> | null
  sipCallId?: string | null
  message?: string | null
  raw?: unknown
}) {
  await recordEvent({
    id: crypto.randomUUID(),
    ts: input.ts,
    source: "system",
    level: input.level ?? "info",
    event: input.event,
    room: input.room ?? str(input.call?.room),
    participant: input.participant ?? null,
    callId: callIdOf(input.call ?? null),
    sipCallId: input.sipCallId ?? str(input.call?.sipCallId),
    message: input.message ?? null,
    raw: input.raw,
  })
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
    const sipCallStatus = normalizedSipCallStatus(attrs)
    const sipCallAnswered = isAnsweredSipCallStatus(sipCallStatus)
    // ParticipantInfo_Kind.SIP === 3
    const isSip = Boolean(sipCallId) || (ev.participant as { kind?: number } | undefined)?.kind === 3 || isSipIdentity(participant)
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

    // Maintain call lifecycle for both telephony and browser participants.
    if (room) {
      const existing = await findExistingCall({
        sipCallId,
        room,
        participant,
        allowRoomFallback: !isSip || event === "participant_left" || event === "participant_connection_aborted" || event === "room_finished",
      })
      const provisional = normalizeCallWebhook({
        ...(isRecord(roomMetadata) ? roomMetadata : {}),
        ...(isRecord(participantMetadata) ? participantMetadata : {}),
        event,
        room,
        participant,
        participantIdentity: participant,
        participantId: ev.participant?.sid ?? null,
        sipCallId,
        trunkId,
        attributes: attrs,
      }, { room, participantIdentity: participant, participantId: ev.participant?.sid ?? null, sipCallId, trunkId }, { inferStatusFromEvent: false })

      const direction = directionOf(existing, provisional.patch.direction ?? "inbound")
      // Outbound: we dial the remote party, so to = remote, from = our trunk.
      // Inbound: the remote party dials our trunk, so from = remote, to = trunk.
      const fromNumber = isSip ? (direction === "outbound" ? trunkNumber : remoteNumber) : undefined
      const toNumber = isSip ? (direction === "outbound" ? remoteNumber : trunkNumber) : undefined
      const normalized = normalizeCallWebhook({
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
      }, {
        direction,
        room,
        participantIdentity: participant,
        participantId: ev.participant?.sid ?? null,
        sipCallId,
        trunkId,
        fromNumber,
        toNumber,
      }, { inferStatusFromEvent: false })
      const match = matchForCall(existing, normalized.match)
      const happenedAt = new Date(ts * 1000)
      const currentStatus = str(existing?.status)
      const existingAnsweredAt = dateValue(existing?.answeredAt)
      const participantSid = ev.participant?.sid ?? null
      // Use the real participant name only; never fall back to the identity.
      const participantName = ev.participant?.name?.trim() || null
      // Map agent (non-SIP) participants to a stable agents-table row.
      const resolvedAgent = isSip ? null : await resolveAgentByIdentity(participant, participantName)

      if (event === "participant_joined" && isSip) {
        const outboundAnswered = direction === "outbound" && sipCallAnswered
        const answeredAt = outboundAnswered ? (existingAnsweredAt ?? happenedAt) : existingAnsweredAt
        const status: CallStatus = outboundAnswered || currentStatus === "active" ? "active" : "ringing"
        const updated = (await mergeCallData(match, {
          ...normalized.patch,
          direction,
          status,
          startedAt: earliestDate(dateValue(existing?.startedAt), happenedAt),
          answeredAt,
          participantId: participantSid,
          participantIdentity: participant,
          sipCallId,
          trunkId,
          fromNumber,
          toNumber,
          metadata: {
            ...(isRecord(normalized.patch.metadata) ? normalized.patch.metadata : {}),
            attributes: attrs,
            ...lifecycleMetadata({
              callerJoinedAt: happenedAt.toISOString(),
              sipJoinedAt: happenedAt.toISOString(),
              inboundRingStartedAt: direction === "inbound" ? happenedAt.toISOString() : undefined,
              outboundDialStartedAt: direction === "outbound" ? happenedAt.toISOString() : undefined,
              answeredAt: outboundAnswered ? answeredAt?.toISOString() : undefined,
              pickupDelaySec: outboundAnswered ? secondsBetween(str(existing?.startedAt) ?? str(existing?.createdAt), answeredAt) : undefined,
            }),
            sipParticipant: { identity: participant, sid: participantSid, joinedAt: happenedAt.toISOString() },
          },
        })) as Record<string, unknown>
        if (outboundAnswered) {
          const waitSec = secondsBetween(str(updated.startedAt) ?? str(updated.createdAt), answeredAt)
          await recordLifecycle({
            event: "call.lifecycle.answered",
            ts,
            room,
            participant,
            call: updated,
            sipCallId,
            message: waitSec === null ? "Outbound call answered" : `Outbound call answered after ${waitSec}s`,
            raw: { direction, sipCallStatus, waitSec },
          })
        } else if (direction === "outbound") {
          await recordLifecycle({
            event: "call.outbound.dialing",
            ts,
            room,
            participant,
            call: updated,
            sipCallId,
            message: "Outbound SIP leg is dialing",
            raw: { direction, sipCallStatus },
          })
        } else {
          await recordLifecycle({
            event: "call.inbound.ringing",
            ts,
            room,
            participant,
            call: updated,
            sipCallId,
            message: "Inbound caller is waiting for an agent",
            raw: { direction },
          })
        }
      } else if (event === "participant_joined" && existing) {
        const startedAt = dateValue(existing?.startedAt) ?? dateValue(existing?.createdAt)
        const staleInboundAnswer = direction === "inbound"
          && existingAnsweredAt !== null
          && startedAt !== null
          && existingAnsweredAt.getTime() <= startedAt.getTime()
        const answeredAt = direction === "inbound"
          ? (staleInboundAnswer ? happenedAt : existingAnsweredAt ?? happenedAt)
          : (existingAnsweredAt ?? happenedAt)
        const waitSec = secondsBetween(startedAt, answeredAt)
        const wasAnswered = Boolean(!staleInboundAnswer && existingAnsweredAt && currentStatus === "active")
        const updated = (await mergeCallData(match, {
          ...agentPatch(normalized.patch, participant, participantSid, participantName, resolvedAgent),
          direction,
          status: "active",
          answeredAt,
          metadata: {
            ...(isRecord(normalized.patch.metadata) ? normalized.patch.metadata : {}),
            ...lifecycleMetadata({
              agentJoinedAt: happenedAt.toISOString(),
              answeredAt: answeredAt.toISOString(),
              pickupDelaySec: waitSec ?? undefined,
            }),
            agentParticipant: { identity: participant, sid: participantSid, name: resolvedAgent?.name ?? participantName, joinedAt: happenedAt.toISOString() },
          },
        })) as Record<string, unknown>
        await recordLifecycle({
          event: wasAnswered ? "call.agent.joined" : "call.lifecycle.answered",
          ts,
          room,
          participant,
          call: updated,
          sipCallId: str(updated.sipCallId),
          message: wasAnswered ? "Agent joined the active call" : `Call answered after ${waitSec ?? 0}s`,
          raw: { direction, participantKind: "agent", wasAnswered },
        })
      } else if ((event === "participant_left" || event === "participant_connection_aborted") && existing) {
        const alreadyEnded = isTerminalCallStatus(existing.status) && Boolean(existing.endedAt)
        if (alreadyEnded) {
          await drainCallRoom({ room, callId: callIdOf(existing), sipCallId: str(existing.sipCallId), reason: "participant_left_after_terminal", eventTs: ts })
        } else {
          const terminalStatus = terminalStatusForDisconnect({
            currentStatus,
            answeredAt: existingAnsweredAt,
            normalizedStatus: normalized.patch.status as CallStatus | null,
            participantKind: isSip ? "sip" : "agent",
          })
          const reason = terminalStatus === "dropped"
            ? "agent_left_before_answer"
            : terminalStatus === "no_answer"
              ? "no_answer"
              : `${isSip ? "sip" : "agent"}_participant_left`
          const durationSec = existingAnsweredAt ? secondsBetween(existingAnsweredAt, happenedAt) ?? 0 : 0
          const patch = isSip ? normalized.patch : agentPatch(normalized.patch, participant, participantSid, participantName, resolvedAgent)
          const updated = (await mergeCallData(match, {
            ...patch,
            direction,
            status: terminalStatus,
            endedAt: happenedAt,
            durationSec,
            disconnectReason: reason,
            metadata: {
              ...(isRecord(patch.metadata) ? patch.metadata : {}),
              ...lifecycleMetadata({
                endedAt: happenedAt.toISOString(),
                callerLeftAt: isSip ? happenedAt.toISOString() : undefined,
                sipLeftAt: isSip ? happenedAt.toISOString() : undefined,
                agentLeftAt: isSip ? undefined : happenedAt.toISOString(),
                talkTimeSec: durationSec,
                totalElapsedSec: secondsBetween(str(existing.startedAt) ?? str(existing.createdAt), happenedAt) ?? undefined,
              }),
              leftParticipant: {
                identity: participant,
                sid: participantSid,
                kind: isSip ? "sip" : "agent",
                leftAt: happenedAt.toISOString(),
              },
            },
          })) as Record<string, unknown>
          await recordLifecycle({
            event: "call.lifecycle.ended",
            ts,
            level: terminalStatus === "completed" ? "info" : "warn",
            room,
            participant,
            call: updated,
            sipCallId: str(updated.sipCallId),
            message: `Call ended because ${participant || "a participant"} left`,
            raw: { direction, reason, terminalStatus, durationSec },
          })
          await drainCallRoom({ room, callId: str(updated.id), sipCallId: str(updated.sipCallId), reason, eventTs: ts })
        }
      } else if ((event === "participant_left" || event === "participant_connection_aborted") && isSip) {
        const terminalStatus = terminalStatusForDisconnect({
          currentStatus,
          answeredAt: null,
          normalizedStatus: normalized.patch.status as CallStatus | null,
          participantKind: "sip",
        })
        const reason = terminalStatus === "no_answer" ? "no_answer" : "sip_participant_left"
        const updated = (await mergeCallData(match, {
          ...normalized.patch,
          direction,
          status: terminalStatus,
          endedAt: happenedAt,
          durationSec: 0,
          disconnectReason: reason,
          participantId: participantSid,
          participantIdentity: participant,
          sipCallId,
          trunkId,
          fromNumber,
          toNumber,
          metadata: lifecycleMetadata({
            endedAt: happenedAt.toISOString(),
            callerLeftAt: happenedAt.toISOString(),
            sipLeftAt: happenedAt.toISOString(),
            talkTimeSec: 0,
            totalElapsedSec: 0,
          }),
        })) as Record<string, unknown>
        await recordLifecycle({
          event: "call.lifecycle.ended",
          ts,
          level: "warn",
          room,
          participant,
          call: updated,
          sipCallId: str(updated.sipCallId),
          message: `Call ended because ${participant || "the SIP participant"} left`,
          raw: { direction, reason, terminalStatus, durationSec: 0 },
        })
        await drainCallRoom({ room, callId: str(updated.id), sipCallId: str(updated.sipCallId), reason, eventTs: ts })
      } else if (event === "room_finished" && existing && !isTerminalCallStatus(existing.status)) {
        const terminalStatus = terminalStatusForDisconnect({
          currentStatus,
          answeredAt: existingAnsweredAt,
          normalizedStatus: normalized.patch.status as CallStatus | null,
        })
        const durationSec = existingAnsweredAt ? secondsBetween(existingAnsweredAt, happenedAt) ?? 0 : 0
        const updated = (await mergeCallData(match, {
          direction,
          status: terminalStatus,
          endedAt: happenedAt,
          durationSec,
          disconnectReason: "room_finished",
          metadata: lifecycleMetadata({
            roomFinishedAt: happenedAt.toISOString(),
            endedAt: happenedAt.toISOString(),
            talkTimeSec: durationSec,
          }),
        })) as Record<string, unknown>
        await recordLifecycle({
          event: "call.lifecycle.ended",
          ts,
          level: terminalStatus === "completed" ? "info" : "warn",
          room,
          participant,
          call: updated,
          sipCallId: str(updated.sipCallId),
          message: "Call ended when the LiveKit room finished",
          raw: { direction, terminalStatus, durationSec },
        })
      } else if (isSip) {
        const shouldMarkAnswered = direction === "outbound"
          && sipCallAnswered
          && !existingAnsweredAt
          && !isTerminalCallStatus(currentStatus)
        const updated = await mergeCallData(match, {
          ...normalized.patch,
          ...(shouldMarkAnswered ? { status: "active" as CallStatus, answeredAt: happenedAt } : {}),
          metadata: {
            ...(isRecord(normalized.patch.metadata) ? normalized.patch.metadata : {}),
            attributes: attrs,
            ...lifecycleMetadata({
              answeredAt: shouldMarkAnswered ? happenedAt.toISOString() : undefined,
              pickupDelaySec: shouldMarkAnswered ? secondsBetween(str(existing?.startedAt) ?? str(existing?.createdAt), happenedAt) : undefined,
              firstCallerMediaAt: event === "track_published" ? happenedAt.toISOString() : undefined,
            }),
          },
        }) as Record<string, unknown> | null
        if (shouldMarkAnswered) {
          const waitSec = secondsBetween(str(updated?.startedAt) ?? str(updated?.createdAt), happenedAt)
          await recordLifecycle({
            event: "call.lifecycle.answered",
            ts,
            room,
            participant,
            call: updated,
            sipCallId: str(updated?.sipCallId) ?? sipCallId,
            message: waitSec === null ? "Outbound call answered" : `Outbound call answered after ${waitSec}s`,
            raw: { direction, sipCallStatus, waitSec },
          })
        }
      } else if (existing) {
        await mergeCallData(match, {
          metadata: {
            ...lifecycleMetadata({
              firstAgentMediaAt: event === "track_published" ? happenedAt.toISOString() : undefined,
              roomFinishedAt: event === "room_finished" ? happenedAt.toISOString() : undefined,
            }),
            livekitParticipant: {
              identity: participant,
              sid: participantSid,
              name: resolvedAgent?.name ?? participantName,
              lastEvent: event,
              at: happenedAt.toISOString(),
            },
          },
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
