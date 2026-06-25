/**
 * SipCallHandler — telephony leg (the caller/callee participant).
 *
 * Owns the SIP side of the lifecycle:
 *   onJoined  -> the SIP leg connected: outbound dialing/answered, inbound ringing.
 *   onLeft    -> the SIP leg dropped: resolve the terminal status and drain the room.
 *   onOther   -> any later SIP event: mark an outbound leg answered once it picks up.
 */

import { drainCallRoom, isTerminalCallStatus, terminalStatusForDisconnect } from "@/lib/call-lifecycle"
import { lifecycleMetadata, secondsBetween } from "@/lib/livekit/lifecycle"
import { callIdOf, dateValue, earliestDate, isRecord, str } from "@/lib/livekit/util"
import { BaseCallWebhookHandler } from "@/lib/livekit/handlers/base"
import type { CallStatus } from "@/lib/db/models/call"

type CallRow = Record<string, unknown>

export class SipCallHandler extends BaseCallWebhookHandler {
  // ---- participant_joined: the SIP leg connected ----
  protected async onJoined(): Promise<void> {
    const ctx = this.ctx
    const { direction, existing, existingAnsweredAt, currentStatus, normalized } = this
    const outboundAnswered = direction === "outbound" && ctx.sipAnswered
    const answeredAt = outboundAnswered ? existingAnsweredAt ?? ctx.happenedAt : existingAnsweredAt
    const status: CallStatus = outboundAnswered || currentStatus === "active" ? "active" : "ringing"

    const updated = await this.merge({
      ...normalized.patch,
      direction,
      status,
      startedAt: earliestDate(dateValue(existing?.startedAt), ctx.happenedAt),
      answeredAt,
      participantId: ctx.participantSid,
      participantIdentity: ctx.participant,
      sipCallId: ctx.sipCallId,
      trunkId: ctx.trunkId,
      fromNumber: this.fromNumber,
      toNumber: this.toNumber,
      metadata: {
        ...(isRecord(normalized.patch.metadata) ? normalized.patch.metadata : {}),
        attributes: ctx.attrs,
        ...lifecycleMetadata({
          callerJoinedAt: this.iso,
          sipJoinedAt: this.iso,
          inboundRingStartedAt: direction === "inbound" ? this.iso : undefined,
          outboundDialStartedAt: direction === "outbound" ? this.iso : undefined,
          answeredAt: outboundAnswered ? answeredAt?.toISOString() : undefined,
          pickupDelaySec: outboundAnswered
            ? secondsBetween(str(existing?.startedAt) ?? str(existing?.createdAt), answeredAt)
            : undefined,
        }),
        sipParticipant: { identity: ctx.participant, sid: ctx.participantSid, joinedAt: this.iso },
      },
    })

    if (outboundAnswered) {
      const waitSec = secondsBetween(str(updated.startedAt) ?? str(updated.createdAt), answeredAt)
      await this.recordLifecycle({
        event: "call.lifecycle.answered",
        call: updated,
        sipCallId: ctx.sipCallId,
        message: waitSec === null ? "Outbound call answered" : `Outbound call answered after ${waitSec}s`,
        raw: { direction, sipCallStatus: ctx.sipCallStatus, waitSec },
      })
    } else if (direction === "outbound") {
      await this.recordLifecycle({
        event: "call.outbound.dialing",
        call: updated,
        sipCallId: ctx.sipCallId,
        message: "Outbound SIP leg is dialing",
        raw: { direction, sipCallStatus: ctx.sipCallStatus },
      })
    } else {
      await this.recordLifecycle({
        event: "call.inbound.ringing",
        call: updated,
        sipCallId: ctx.sipCallId,
        message: "Inbound caller is waiting for an agent",
        raw: { direction },
      })
    }
  }

  // ---- participant_left / participant_connection_aborted: the SIP leg dropped ----
  protected async onLeft(): Promise<void> {
    if (this.existing) {
      await this.onExistingLeft(this.existing)
    } else {
      await this.onOrphanLeft()
    }
  }

  private async onExistingLeft(existing: CallRow): Promise<void> {
    const ctx = this.ctx
    if (isTerminalCallStatus(existing.status) && Boolean(existing.endedAt)) {
      await drainCallRoom({
        room: ctx.room!,
        callId: callIdOf(existing),
        sipCallId: str(existing.sipCallId),
        reason: "participant_left_after_terminal",
        eventTs: ctx.ts,
      })
      return
    }

    const terminalStatus = terminalStatusForDisconnect({
      currentStatus: this.currentStatus,
      answeredAt: this.existingAnsweredAt,
      normalizedStatus: this.normalized.patch.status ?? null,
      participantKind: "sip",
    })
    const reason = terminalStatus === "no_answer" ? "no_answer" : "sip_participant_left"
    const durationSec = this.existingAnsweredAt ? secondsBetween(this.existingAnsweredAt, ctx.happenedAt) ?? 0 : 0

    const updated = await this.merge({
      ...this.normalized.patch,
      direction: this.direction,
      status: terminalStatus,
      endedAt: ctx.happenedAt,
      durationSec,
      disconnectReason: reason,
      metadata: {
        ...(isRecord(this.normalized.patch.metadata) ? this.normalized.patch.metadata : {}),
        ...lifecycleMetadata({
          endedAt: this.iso,
          callerLeftAt: this.iso,
          sipLeftAt: this.iso,
          talkTimeSec: durationSec,
          totalElapsedSec: secondsBetween(str(existing.startedAt) ?? str(existing.createdAt), ctx.happenedAt) ?? undefined,
        }),
        leftParticipant: { identity: ctx.participant, sid: ctx.participantSid, kind: "sip", leftAt: this.iso },
      },
    })

    await this.recordLifecycle({
      event: "call.lifecycle.ended",
      level: terminalStatus === "completed" ? "info" : "warn",
      call: updated,
      sipCallId: str(updated.sipCallId),
      message: `Call ended because ${ctx.participant || "the SIP participant"} left`,
      raw: { direction: this.direction, reason, terminalStatus, durationSec, participantKind: "sip" },
    })
    await drainCallRoom({ room: ctx.room!, callId: str(updated.id), sipCallId: str(updated.sipCallId), reason, eventTs: ctx.ts })
  }

  private async onOrphanLeft(): Promise<void> {
    const ctx = this.ctx
    const terminalStatus = terminalStatusForDisconnect({
      currentStatus: this.currentStatus,
      answeredAt: null,
      normalizedStatus: this.normalized.patch.status ?? null,
      participantKind: "sip",
    })
    const reason = terminalStatus === "no_answer" ? "no_answer" : "sip_participant_left"

    const updated = await this.merge({
      ...this.normalized.patch,
      direction: this.direction,
      status: terminalStatus,
      endedAt: ctx.happenedAt,
      durationSec: 0,
      disconnectReason: reason,
      participantId: ctx.participantSid,
      participantIdentity: ctx.participant,
      sipCallId: ctx.sipCallId,
      trunkId: ctx.trunkId,
      fromNumber: this.fromNumber,
      toNumber: this.toNumber,
      metadata: lifecycleMetadata({
        endedAt: this.iso,
        callerLeftAt: this.iso,
        sipLeftAt: this.iso,
        talkTimeSec: 0,
        totalElapsedSec: 0,
      }),
    })

    await this.recordLifecycle({
      event: "call.lifecycle.ended",
      level: "warn",
      call: updated,
      sipCallId: str(updated.sipCallId),
      message: `Call ended because ${ctx.participant || "the SIP participant"} left`,
      raw: { direction: this.direction, reason, terminalStatus, durationSec: 0 },
    })
    await drainCallRoom({ room: ctx.room!, callId: str(updated.id), sipCallId: str(updated.sipCallId), reason, eventTs: ctx.ts })
  }

  // ---- any later SIP event: mark an outbound leg answered once it picks up ----
  protected async onOther(): Promise<void> {
    const ctx = this.ctx
    const shouldMarkAnswered =
      this.direction === "outbound" &&
      ctx.sipAnswered &&
      !this.existingAnsweredAt &&
      !isTerminalCallStatus(this.currentStatus)

    const updated = await this.merge({
      ...this.normalized.patch,
      ...(shouldMarkAnswered ? { status: "active" as CallStatus, answeredAt: ctx.happenedAt } : {}),
      metadata: {
        ...(isRecord(this.normalized.patch.metadata) ? this.normalized.patch.metadata : {}),
        attributes: ctx.attrs,
        ...lifecycleMetadata({
          answeredAt: shouldMarkAnswered ? this.iso : undefined,
          pickupDelaySec: shouldMarkAnswered
            ? secondsBetween(str(this.existing?.startedAt) ?? str(this.existing?.createdAt), ctx.happenedAt)
            : undefined,
          firstCallerMediaAt: ctx.event === "track_published" ? this.iso : undefined,
        }),
      },
    })

    if (shouldMarkAnswered) {
      const waitSec = secondsBetween(str(updated.startedAt) ?? str(updated.createdAt), ctx.happenedAt)
      await this.recordLifecycle({
        event: "call.lifecycle.answered",
        call: updated,
        sipCallId: str(updated.sipCallId) ?? ctx.sipCallId,
        message: waitSec === null ? "Outbound call answered" : `Outbound call answered after ${waitSec}s`,
        raw: { direction: this.direction, sipCallStatus: ctx.sipCallStatus, waitSec },
      })
    }
  }
}
