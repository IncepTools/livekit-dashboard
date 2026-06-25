/**
 * BaseCallWebhookHandler — the shared skeleton for turning a single LiveKit
 * transport event into call-lifecycle writes.
 *
 * `process()` is a template method: it records the raw event, resolves the
 * matching call + direction + the normalized DB patch, then dispatches to the
 * event-phase hooks. Subclasses (SipCallHandler, AgentCallHandler) implement
 * only the phase bodies that differ by participant kind. Exactly one subclass
 * runs per event — the factory picks it from `ctx.isSip`.
 */

import { callsRepo, eventsRepo, type UpsertCallInput } from "@/lib/db/repo"
import { normalizeCallWebhook, type NormalizedCallWebhookData } from "@/lib/call-crm"
import { isTerminalCallStatus, secondsBetween, terminalStatusForDisconnect } from "@/lib/call-lifecycle"
import { resolveAgentByIdentity, type ResolvedAgent } from "@/lib/agent-registry"
import type { EventLevel } from "@/lib/db/models/webhook-event"
import type { CallDirection } from "@/lib/db/models/call"
import { lifecycleMetadata } from "@/lib/livekit/lifecycle"
import { callIdOf, dateValue, isRecord, str } from "@/lib/livekit/util"
import type { LiveKitWebhookContext } from "@/lib/livekit/context"

type CallRow = Record<string, unknown>

type CallMatch = { sipCallId: string | null; room: string | null; participantIdentity: string | null }

function levelFor(event: string): EventLevel {
  const e = event.toLowerCase()
  if (e.includes("error") || e.includes("failed") || e.includes("disconnect")) return "error"
  if (e.includes("finished") || e.includes("left") || e.includes("aborted") || e.includes("deleted")) return "warn"
  return "info"
}

function directionOf(call: CallRow | null, fallback: CallDirection): CallDirection {
  const direction = str(call?.direction)
  return direction === "outbound" || direction === "inbound" ? direction : fallback
}

function matchForCall(
  call: CallRow | null,
  fallback: { sipCallId?: string | null; room?: string | null; participantIdentity?: string | null },
): CallMatch {
  return {
    sipCallId: str(call?.sipCallId) ?? fallback.sipCallId ?? null,
    room: str(call?.room) ?? fallback.room ?? null,
    participantIdentity: str(call?.participantIdentity) ?? fallback.participantIdentity ?? null,
  }
}

async function findExistingCall(input: {
  sipCallId: string | null
  room: string | null
  participant: string | null
  allowRoomFallback: boolean
}): Promise<CallRow | null> {
  const matched = await callsRepo.findCallByMatch({
    sipCallId: input.sipCallId,
    room: input.room,
    participantIdentity: input.participant,
  })
  if (matched || !input.room || !input.allowRoomFallback) return matched
  return (await callsRepo.findLatestCallByRoom(input.room, { openOnly: true })) ?? (await callsRepo.findLatestCallByRoom(input.room))
}

export abstract class BaseCallWebhookHandler {
  protected readonly ctx: LiveKitWebhookContext

  // Resolved once in process() before dispatch; available to every phase hook.
  protected existing: CallRow | null = null
  protected direction: CallDirection = "inbound"
  protected fromNumber: string | undefined
  protected toNumber: string | undefined
  protected normalized!: NormalizedCallWebhookData
  protected match!: CallMatch
  protected currentStatus: string | null = null
  protected existingAnsweredAt: Date | null = null
  protected resolvedAgent: ResolvedAgent | null = null

  constructor(ctx: LiveKitWebhookContext) {
    this.ctx = ctx
  }

  async process(): Promise<void> {
    const ctx = this.ctx
    await eventsRepo.recordEvent({
      id: ctx.eventId ?? crypto.randomUUID(),
      ts: ctx.ts,
      source: ctx.isSip ? "sip" : "livekit",
      level: levelFor(ctx.event),
      event: ctx.event,
      room: ctx.room,
      participant: ctx.participant,
      callId: ctx.sipCallId,
      sipCallId: ctx.sipCallId,
      raw: ctx.raw,
    })

    // Maintain call lifecycle for both telephony and browser participants.
    if (!ctx.room) return

    this.existing = await findExistingCall({
      sipCallId: ctx.sipCallId,
      room: ctx.room,
      participant: ctx.participant,
      allowRoomFallback: ctx.allowRoomFallback,
    })

    const roomMeta = isRecord(ctx.roomMetadata) ? ctx.roomMetadata : {}
    const partMeta = isRecord(ctx.participantMetadata) ? ctx.participantMetadata : {}

    // First pass: derive direction from metadata/existing without from/to numbers.
    const provisional = normalizeCallWebhook(
      {
        ...roomMeta,
        ...partMeta,
        event: ctx.event,
        room: ctx.room,
        participant: ctx.participant,
        participantIdentity: ctx.participant,
        participantId: ctx.participantSid,
        sipCallId: ctx.sipCallId,
        trunkId: ctx.trunkId,
        attributes: ctx.attrs,
      },
      { room: ctx.room, participantIdentity: ctx.participant, participantId: ctx.participantSid, sipCallId: ctx.sipCallId, trunkId: ctx.trunkId },
      { inferStatusFromEvent: false },
    )
    this.direction = directionOf(this.existing, provisional.patch.direction ?? "inbound")
    const { fromNumber, toNumber } = ctx.fromToFor(this.direction)
    this.fromNumber = fromNumber
    this.toNumber = toNumber

    // Second pass: now that direction is known, fold in the resolved from/to.
    this.normalized = normalizeCallWebhook(
      {
        ...roomMeta,
        ...partMeta,
        event: ctx.event,
        direction: this.direction,
        room: ctx.room,
        participant: ctx.participant,
        participantIdentity: ctx.participant,
        participantId: ctx.participantSid,
        sipCallId: ctx.sipCallId,
        trunkId: ctx.trunkId,
        fromNumber,
        toNumber,
        attributes: ctx.attrs,
      },
      {
        direction: this.direction,
        room: ctx.room,
        participantIdentity: ctx.participant,
        participantId: ctx.participantSid,
        sipCallId: ctx.sipCallId,
        trunkId: ctx.trunkId,
        fromNumber,
        toNumber,
      },
      { inferStatusFromEvent: false },
    )

    this.match = matchForCall(this.existing, this.normalized.match)
    this.currentStatus = str(this.existing?.status)
    this.existingAnsweredAt = dateValue(this.existing?.answeredAt)
    // Map agent (non-SIP) participants to a stable agents-table row.
    this.resolvedAgent = ctx.isSip ? null : await resolveAgentByIdentity(ctx.participant, ctx.participantName)

    switch (ctx.event) {
      case "participant_joined":
        await this.onJoined()
        break
      case "participant_left":
      case "participant_connection_aborted":
        await this.onLeft()
        break
      case "room_finished":
        await this.onRoomFinished()
        break
      default:
        await this.onOther()
    }
  }

  // ---- Phase hooks (implemented per participant kind) ----

  protected abstract onJoined(): Promise<void>
  protected abstract onLeft(): Promise<void>
  protected abstract onOther(): Promise<void>

  /**
   * room_finished is kind-agnostic: close an open call as terminal. When the
   * call is already terminal (or absent) it falls through to onOther(), which
   * records the room_finished media/lifecycle timestamp for the right kind.
   */
  protected async onRoomFinished(): Promise<void> {
    const { existing } = this
    if (!existing || isTerminalCallStatus(existing.status)) {
      await this.onOther()
      return
    }
    const terminalStatus = terminalStatusForDisconnect({
      currentStatus: this.currentStatus,
      answeredAt: this.existingAnsweredAt,
      normalizedStatus: this.normalized.patch.status ?? null,
    })
    const durationSec = this.existingAnsweredAt ? secondsBetween(this.existingAnsweredAt, this.ctx.happenedAt) ?? 0 : 0
    const updated = await this.merge({
      direction: this.direction,
      status: terminalStatus,
      endedAt: this.ctx.happenedAt,
      durationSec,
      disconnectReason: "room_finished",
      metadata: lifecycleMetadata({
        roomFinishedAt: this.iso,
        endedAt: this.iso,
        talkTimeSec: durationSec,
      }),
    })
    await this.recordLifecycle({
      event: "call.lifecycle.ended",
      level: terminalStatus === "completed" ? "info" : "warn",
      call: updated,
      sipCallId: str(updated.sipCallId),
      message: "Call ended when the LiveKit room finished",
      raw: { direction: this.direction, terminalStatus, durationSec },
    })
  }

  // ---- Shared helpers for subclasses ----

  /** ISO timestamp of when this event happened (LiveKit createdAt). */
  protected get iso(): string {
    return this.ctx.happenedAt.toISOString()
  }

  protected async merge(patch: Partial<UpsertCallInput> & { direction?: CallDirection }): Promise<CallRow> {
    return (await callsRepo.mergeCallData(this.match, patch)) as CallRow
  }

  /**
   * Strip the SIP/identity fields from an agent patch and attach the resolved
   * agent id + agentParticipant metadata. Mirrors the agent-leg write shape.
   */
  protected agentPatch(patch: Partial<UpsertCallInput> & { direction?: CallDirection }) {
    const rest = { ...patch }
    delete rest.participantIdentity
    delete rest.participantId
    delete rest.sipCallId
    delete rest.fromNumber
    delete rest.toNumber
    return {
      ...rest,
      agentId: this.resolvedAgent?.uuid ?? patch.agentId,
      metadata: {
        ...(isRecord(patch.metadata) ? patch.metadata : {}),
        agentParticipant: {
          identity: this.ctx.participant,
          sid: this.ctx.participantSid,
          name: this.resolvedAgent?.name ?? this.ctx.participantName,
        },
      },
    }
  }

  protected async recordLifecycle(input: {
    event: string
    level?: EventLevel
    call?: CallRow | null
    sipCallId?: string | null
    message?: string | null
    raw?: unknown
  }): Promise<void> {
    await eventsRepo.recordEvent({
      id: crypto.randomUUID(),
      ts: this.ctx.ts,
      source: "system",
      level: input.level ?? "info",
      event: input.event,
      room: this.ctx.room ?? str(input.call?.room),
      participant: this.ctx.participant ?? null,
      callId: callIdOf(input.call ?? null),
      sipCallId: input.sipCallId ?? str(input.call?.sipCallId),
      message: input.message ?? null,
      raw: input.raw,
    })
  }

}
