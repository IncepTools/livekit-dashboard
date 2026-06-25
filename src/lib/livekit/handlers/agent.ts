/**
 * AgentCallHandler — the non-SIP (browser / AI) agent participant, plus
 * room-level events (room_finished carries no participant, so isSip is false).
 *
 *   onJoined        -> the agent joined: the call is answered / active.
 *   onLeft          -> the agent left; if they left before the SIP leg the call
 *                      is force-cut as "dropped".
 *   onRoomFinished  -> inherited from base (kind-agnostic terminal close).
 *   onOther         -> record agent media / room_finished timeline metadata.
 */

import { drainCallRoom, isTerminalCallStatus } from "@/lib/call-lifecycle"
import { lifecycleMetadata, secondsBetween } from "@/lib/livekit/lifecycle"
import { callIdOf, dateValue, isRecord, str } from "@/lib/livekit/util"
import { BaseCallWebhookHandler } from "@/lib/livekit/handlers/base"

export class AgentCallHandler extends BaseCallWebhookHandler {
  // ---- participant_joined: the agent joined -> call answered/active ----
  protected async onJoined(): Promise<void> {
    const existing = this.existing
    if (!existing) return
    const ctx = this.ctx
    const { direction, existingAnsweredAt, currentStatus, normalized } = this

    const startedAt = dateValue(existing.startedAt) ?? dateValue(existing.createdAt)
    const staleInboundAnswer =
      direction === "inbound" &&
      existingAnsweredAt !== null &&
      startedAt !== null &&
      existingAnsweredAt.getTime() <= startedAt.getTime()
    const answeredAt =
      direction === "inbound"
        ? staleInboundAnswer
          ? ctx.happenedAt
          : existingAnsweredAt ?? ctx.happenedAt
        : existingAnsweredAt ?? ctx.happenedAt
    const waitSec = secondsBetween(startedAt, answeredAt)
    const wasAnswered = Boolean(!staleInboundAnswer && existingAnsweredAt && currentStatus === "active")

    const updated = await this.merge({
      ...this.agentPatch(normalized.patch),
      direction,
      status: "active",
      answeredAt,
      metadata: {
        ...(isRecord(normalized.patch.metadata) ? normalized.patch.metadata : {}),
        ...lifecycleMetadata({
          agentJoinedAt: this.iso,
          answeredAt: answeredAt.toISOString(),
          pickupDelaySec: waitSec ?? undefined,
        }),
        agentParticipant: {
          identity: ctx.participant,
          sid: ctx.participantSid,
          name: this.resolvedAgent?.name ?? ctx.participantName,
          joinedAt: this.iso,
        },
      },
    })

    await this.recordLifecycle({
      event: wasAnswered ? "call.agent.joined" : "call.lifecycle.answered",
      call: updated,
      sipCallId: str(updated.sipCallId),
      message: wasAnswered ? "Agent joined the active call" : `Call answered after ${waitSec ?? 0}s`,
      raw: { direction, participantKind: "agent", wasAnswered },
    })
  }

  // ---- participant_left / aborted: agent left (before the SIP leg -> dropped) ----
  protected async onLeft(): Promise<void> {
    const existing = this.existing
    if (!existing) return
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

    const terminalStatus = "dropped" as const
    const reason = "agent_left_before_sip"
    const durationSec = this.existingAnsweredAt ? secondsBetween(this.existingAnsweredAt, ctx.happenedAt) ?? 0 : 0
    const patch = this.agentPatch(this.normalized.patch)

    const updated = await this.merge({
      ...patch,
      direction: this.direction,
      status: terminalStatus,
      endedAt: ctx.happenedAt,
      durationSec,
      disconnectReason: reason,
      error: "Agent left before SIP participant.",
      metadata: {
        ...(isRecord(patch.metadata) ? patch.metadata : {}),
        ...lifecycleMetadata({
          endedAt: this.iso,
          agentLeftAt: this.iso,
          talkTimeSec: durationSec,
          totalElapsedSec: secondsBetween(str(existing.startedAt) ?? str(existing.createdAt), ctx.happenedAt) ?? undefined,
        }),
        leftParticipant: { identity: ctx.participant, sid: ctx.participantSid, kind: "agent", leftAt: this.iso },
      },
    })

    await this.recordLifecycle({
      event: "call.lifecycle.ended",
      level: "error",
      call: updated,
      sipCallId: str(updated.sipCallId),
      message: `Call cut because agent ${ctx.participant || "participant"} left before the SIP participant`,
      raw: { direction: this.direction, reason, terminalStatus, durationSec, participantKind: "agent" },
    })
    await drainCallRoom({ room: ctx.room!, callId: str(updated.id), sipCallId: str(updated.sipCallId), reason, eventTs: ctx.ts })
  }

  // ---- any other agent / room event: record media + participant timeline ----
  protected async onOther(): Promise<void> {
    if (!this.existing) return
    const ctx = this.ctx
    await this.merge({
      metadata: {
        ...lifecycleMetadata({
          firstAgentMediaAt: ctx.event === "track_published" ? this.iso : undefined,
          roomFinishedAt: ctx.event === "room_finished" ? this.iso : undefined,
        }),
        livekitParticipant: {
          identity: ctx.participant,
          sid: ctx.participantSid,
          name: this.resolvedAgent?.name ?? ctx.participantName,
          lastEvent: ctx.event,
          at: this.iso,
        },
      },
    })
  }
}
