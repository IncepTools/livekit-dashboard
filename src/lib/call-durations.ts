/**
 * Call-handling logic (NOT a repository): derives the per-step call durations
 * from the timeline timestamps that webhook handlers / the reconciler stamp into
 * `metadata.lifecycle`. The repository layer applies this transform before
 * persisting; this is the single consumer of the lifecycle key contract
 * (see lib/livekit/lifecycle.ts).
 *
 * Each duration is only filled when not already set explicitly on the patch.
 */

import { dateMs, deepMerge, num, rec, type JsonRecord } from "@/lib/db/json"

function lifecycleFrom(patch: Record<string, unknown>, rowJson: JsonRecord | null): JsonRecord {
  const metadata = patch.metadata !== undefined ? deepMerge(rowJson?.metadata, patch.metadata) : rowJson?.metadata
  return rec(rec(metadata).lifecycle)
}

function firstDateMs(record: JsonRecord, keys: string[]): number | null {
  for (const key of keys) {
    const value = dateMs(record[key])
    if (value !== null) return value
  }
  return null
}

function firstNum(record: JsonRecord, keys: string[]): number | null {
  for (const key of keys) {
    const value = num(record[key])
    if (value !== null) return Math.max(0, Math.round(value))
  }
  return null
}

function secBetween(startMs: number | null, endMs: number | null): number | null {
  if (startMs === null || endMs === null) return null
  return Math.max(0, Math.round((endMs - startMs) / 1000))
}

function setComputedDuration(patch: Record<string, unknown>, key: string, value: number | null): void {
  if (patch[key] !== undefined || value === null) return
  patch[key] = value
}

export function applyLifecycleDurations<T extends Record<string, unknown>>(patch: T, rowJson: JsonRecord | null): T {
  const target = patch as Record<string, unknown>
  const lifecycle = lifecycleFrom(patch, rowJson)
  const startedMs = dateMs(patch.startedAt ?? rowJson?.startedAt ?? rowJson?.createdAt)
    ?? firstDateMs(lifecycle, ["startedAt", "callerJoinedAt", "sipJoinedAt", "roomStartedAt"])
  const answeredMs = dateMs(patch.answeredAt ?? rowJson?.answeredAt)
    ?? firstDateMs(lifecycle, ["answeredAt", "agentJoinedAt"])
  const endedMs = dateMs(patch.endedAt ?? rowJson?.endedAt)
    ?? firstDateMs(lifecycle, ["endedAt", "callerLeftAt", "sipLeftAt", "agentLeftAt", "roomFinishedAt"])
  const callerJoinedMs = firstDateMs(lifecycle, ["callerJoinedAt", "sipJoinedAt"])
  const callerLeftMs = firstDateMs(lifecycle, ["callerLeftAt", "sipLeftAt"])
  const agentJoinedMs = firstDateMs(lifecycle, ["agentJoinedAt"])
  const agentLeftMs = firstDateMs(lifecycle, ["agentLeftAt"])
  const roomStartedMs = firstDateMs(lifecycle, ["roomStartedAt"])
  const roomFinishedMs = firstDateMs(lifecycle, ["roomFinishedAt"])
  const roomDeletedMs = firstDateMs(lifecycle, ["roomDeletedAt"])

  const explicitTalk = num(patch.durationSec) ?? num(rowJson?.durationSec)
  setComputedDuration(
    patch,
    "waitDurationSec",
    firstNum(lifecycle, ["pickupDelaySec", "waitDurationSec", "callerWaitSec"])
      ?? secBetween(startedMs, answeredMs),
  )
  setComputedDuration(
    patch,
    "talkDurationSec",
    firstNum(lifecycle, ["talkTimeSec", "talkDurationSec"])
      ?? (patch.durationSec !== undefined ? num(patch.durationSec) : null)
      ?? secBetween(answeredMs, endedMs)
      ?? explicitTalk,
  )
  setComputedDuration(
    patch,
    "totalDurationSec",
    firstNum(lifecycle, ["totalElapsedSec", "totalDurationSec"])
      ?? secBetween(startedMs, endedMs),
  )
  setComputedDuration(
    patch,
    "roomDurationSec",
    firstNum(lifecycle, ["roomLifetimeSec", "roomDurationSec"])
      ?? secBetween(roomStartedMs, roomFinishedMs),
  )
  setComputedDuration(
    patch,
    "cleanupDurationSec",
    firstNum(lifecycle, ["cleanupSec", "cleanupDurationSec"])
      ?? secBetween(endedMs, roomDeletedMs),
  )
  setComputedDuration(
    patch,
    "callerDurationSec",
    firstNum(lifecycle, ["sipLegSec", "callerDurationSec"])
      ?? secBetween(callerJoinedMs, callerLeftMs ?? endedMs),
  )
  setComputedDuration(
    patch,
    "agentDurationSec",
    firstNum(lifecycle, ["agentLegSec", "agentDurationSec"])
      ?? secBetween(agentJoinedMs, agentLeftMs ?? endedMs),
  )
  if (target.durationSec === undefined && target.talkDurationSec !== undefined) {
    target.durationSec = target.talkDurationSec
  }
  return patch
}
