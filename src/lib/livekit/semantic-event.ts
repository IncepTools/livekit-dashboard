/**
 * Apply a *semantic* call webhook (a provider's own call.answered/.completed
 * style event, already run through normalizeCallWebhook) to the calls table.
 *
 * Unlike LiveKit transport events (handled by lib/livekit/handlers), these
 * carry the call outcome directly: derive endedAt/duration, merge, and drain
 * the room when the call reaches a terminal status. Shared by the SIP-provider
 * webhook route so the merge/terminal/drain logic lives in one place.
 */

import { drainCallRoom, isTerminalCallStatus, secondsBetween } from "@/lib/call-lifecycle"
import { callsRepo } from "@/lib/db/repo"
import type { NormalizedCallWebhookData } from "@/lib/call-crm"
import { dateValue, str } from "@/lib/livekit/util"

export interface ApplySemanticCallEventResult {
  applied: boolean
  call: Record<string, unknown> | null
}

export async function applySemanticCallEvent(
  normalized: NormalizedCallWebhookData,
  opts: { terminalDrainReason?: string } = {},
): Promise<ApplySemanticCallEventResult> {
  const { match, patch } = normalized
  // Need a way to identify the call: SIP id, or room + participant.
  if (!match.sipCallId && !(match.room && match.participantIdentity)) {
    return { applied: false, call: null }
  }

  const existing =
    (await callsRepo.findCallByMatch(match)) ??
    (match.room ? await callsRepo.findLatestCallByRoom(match.room, { openOnly: true }) : null)

  const endedAt = patch.endedAt ?? (isTerminalCallStatus(patch.status) ? new Date() : undefined)
  const answeredAt = dateValue(patch.answeredAt) ?? dateValue(existing?.answeredAt)
  const durationSec =
    patch.durationSec ?? (endedAt && answeredAt ? secondsBetween(answeredAt, endedAt) ?? undefined : undefined)

  const call = (await callsRepo.mergeCallData(match, { ...patch, endedAt, durationSec })) as Record<string, unknown>

  if (isTerminalCallStatus(call.status) && call.room) {
    await drainCallRoom({
      room: str(call.room)!,
      callId: str(call.id),
      sipCallId: str(call.sipCallId),
      reason: str(call.disconnectReason) ?? opts.terminalDrainReason ?? "sip_webhook_terminal",
    })
  }
  return { applied: true, call }
}
