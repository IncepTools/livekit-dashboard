import { randomUUID } from "node:crypto"

import { getRoomService, isLiveKitConfigured } from "@/lib/livekit-server"
import { findLatestCallByRoom, mergeCallData } from "@/lib/db/repo"
import { logServerEvent } from "@/lib/server-logger"
import type { CallStatus } from "@/lib/db/models/call"

export const OPEN_CALL_STATUSES = ["created", "ringing", "active"] as const
export const TERMINAL_CALL_STATUSES = ["completed", "failed", "no_answer", "busy", "canceled", "dropped"] as const

// Idle-room cleanup thresholds, shared by the reconciler and any caller that
// prunes wasted LiveKit rooms.
export const RING_TIMEOUT_MS = 90_000 // unanswered attempt -> no_answer
export const AGENT_ALONE_GRACE_MS = 30_000 // agent in room with no customer -> dropped
export const EMPTY_ROOM_GRACE_MS = 60_000 // room with zero participants -> deleted

export function isOpenCallStatus(status: unknown): boolean {
  return typeof status === "string" && (OPEN_CALL_STATUSES as readonly string[]).includes(status)
}

export function isTerminalCallStatus(status: unknown): boolean {
  return typeof status === "string" && (TERMINAL_CALL_STATUSES as readonly string[]).includes(status)
}

export function terminalStatusForDisconnect(input: {
  currentStatus?: string | null
  answeredAt?: Date | string | null
  normalizedStatus?: CallStatus | null
  participantKind?: "agent" | "sip" | null
}): CallStatus {
  if (input.normalizedStatus && isTerminalCallStatus(input.normalizedStatus) && input.normalizedStatus !== "completed") {
    return input.normalizedStatus
  }
  if (input.currentStatus === "active" || input.answeredAt) return "completed"
  // Never answered — this was not a successful call, so it must never be
  // "completed" (which would inflate connect/handle metrics).
  // - agent leaving first: they went live before the customer connected -> dropped
  // - the SIP leg (caller/callee) leaving without an answer -> no_answer (missed)
  if (input.participantKind === "agent") return "dropped"
  if (input.participantKind === "sip") return "no_answer"
  return "canceled"
}

export function secondsBetween(start: Date | string | number | null | undefined, end: Date | string | number | null | undefined): number | null {
  if (!start || !end) return null
  const startMs = start instanceof Date ? start.getTime() : typeof start === "number" ? start : new Date(start).getTime()
  const endMs = end instanceof Date ? end.getTime() : typeof end === "number" ? end : new Date(end).getTime()
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null
  return Math.max(0, Math.round((endMs - startMs) / 1000))
}

export interface DrainCallRoomInput {
  room: string
  callId?: string | number | null
  sipCallId?: string | null
  reason: string
  eventTs?: number
}

export interface DrainCallRoomResult {
  removed: number
  failedRemovals: Array<{ identity: string; error: string }>
  deleted: boolean
  deleteError: string | null
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/**
 * LiveKit returns "could not find object" (twirp not_found) when the room no
 * longer exists on a node — including orphaned entries left in the Redis room
 * store after a node restart. Either way the room is gone, so cleanup is done
 * and must not keep retrying.
 */
function isRoomAlreadyGone(err: unknown): boolean {
  const message = errorMessage(err).toLowerCase()
  return message.includes("could not find object") || message.includes("not found") || message.includes("notfound")
}

function str(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim()
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return null
}

function epochSeconds(): number {
  return Math.floor(Date.now() / 1000)
}

async function persistRoomLifecycle(input: DrainCallRoomInput, lifecycle: Record<string, unknown>): Promise<void> {
  try {
    const call = await findLatestCallByRoom(input.room)
    const sipCallId = str(call?.sipCallId) ?? input.sipCallId ?? null
    const participantIdentity = str(call?.participantIdentity)
    if (!sipCallId && !participantIdentity) return
    await mergeCallData(
      { sipCallId, room: input.room, participantIdentity },
      { metadata: { lifecycle } },
    )
  } catch (err) {
    await logServerEvent({
      id: randomUUID(),
      ts: epochSeconds(),
      source: "system",
      level: "warn",
      event: "call.room.lifecycle_update_failed",
      room: input.room,
      callId: input.callId === undefined || input.callId === null ? null : String(input.callId),
      sipCallId: input.sipCallId ?? null,
      message: errorMessage(err),
      raw: { reason: input.reason },
    })
  }
}

export async function drainCallRoom(input: DrainCallRoomInput): Promise<DrainCallRoomResult> {
  const result: DrainCallRoomResult = {
    removed: 0,
    failedRemovals: [],
    deleted: false,
    deleteError: null,
  }

  if (!isLiveKitConfigured()) {
    result.deleteError = "LiveKit is not configured."
    return result
  }

  const room = input.room.trim()
  if (!room) {
    result.deleteError = "Room is missing."
    return result
  }

  const svc = getRoomService()
  let participants: Array<{ identity?: string }> = []
  try {
    participants = await svc.listParticipants(room)
  } catch (err) {
    await logServerEvent({
      id: randomUUID(),
      ts: epochSeconds(),
      source: "system",
      level: "warn",
      event: "call.room.participant_list_failed",
      room,
      callId: input.callId === undefined || input.callId === null ? null : String(input.callId),
      sipCallId: input.sipCallId ?? null,
      message: errorMessage(err),
      raw: { reason: input.reason },
    })
  }

  for (const participant of participants) {
    const identity = participant.identity
    if (!identity) continue
    try {
      await svc.removeParticipant(room, identity)
      result.removed += 1
    } catch (err) {
      result.failedRemovals.push({ identity, error: errorMessage(err) })
    }
  }

  const drainedAt = new Date()
  await logServerEvent({
    id: randomUUID(),
    ts: Math.floor(drainedAt.getTime() / 1000),
    source: "system",
    level: result.failedRemovals.length ? "warn" : "info",
    event: "call.room.drained",
    room,
    callId: input.callId === undefined || input.callId === null ? null : String(input.callId),
    sipCallId: input.sipCallId ?? null,
    message: `Removed ${result.removed} participant(s) from ${room}`,
    raw: { reason: input.reason, failedRemovals: result.failedRemovals },
  })
  await persistRoomLifecycle(input, { roomDrainedAt: drainedAt.toISOString() })

  try {
    await svc.deleteRoom(room)
    result.deleted = true
  } catch (err) {
    // An already-gone / orphaned room is effectively cleaned up — don't fail
    // and don't keep retrying it on every reconcile pass.
    if (isRoomAlreadyGone(err)) result.deleted = true
    else result.deleteError = errorMessage(err)
  }

  const deletedAt = new Date()
  await logServerEvent({
    id: randomUUID(),
    ts: Math.floor(deletedAt.getTime() / 1000),
    source: "system",
    level: result.deleted ? "info" : "warn",
    event: "call.room.deleted",
    room,
    callId: input.callId === undefined || input.callId === null ? null : String(input.callId),
    sipCallId: input.sipCallId ?? null,
    message: result.deleted
      ? `Deleted room ${room}`
      : `Room ${room} cleanup failed${result.deleteError ? `: ${result.deleteError}` : ""}`,
    raw: { reason: input.reason, deleted: result.deleted, deleteError: result.deleteError },
  })
  await persistRoomLifecycle(input, {
    roomCleanupAttemptedAt: deletedAt.toISOString(),
    roomDeletedAt: result.deleted ? deletedAt.toISOString() : undefined,
  })

  return result
}
