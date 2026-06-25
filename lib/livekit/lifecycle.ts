/**
 * Call timeline helpers shared by the webhook handlers and the reconciler.
 *
 * The handlers never compute durations themselves — they only stamp timeline
 * timestamps (and a few precomputed step seconds) into `metadata.lifecycle`.
 * `repo.applyLifecycleDurations` reads exactly the keys documented below and
 * derives wait/talk/total/room/cleanup/caller/agent durations from them. Keep
 * the emitted key set and the consumer in `lib/db/repo.ts` in sync.
 *
 * Timeline keys consumed by repo.applyLifecycleDurations:
 *   start:    startedAt | callerJoinedAt | sipJoinedAt | roomStartedAt
 *   answer:   answeredAt | agentJoinedAt
 *   end:      endedAt | callerLeftAt | sipLeftAt | agentLeftAt | roomFinishedAt
 *   caller leg: callerJoinedAt/sipJoinedAt -> callerLeftAt/sipLeftAt
 *   agent leg:  agentJoinedAt -> agentLeftAt
 *   room:       roomStartedAt -> roomFinishedAt
 *   cleanup:    endedAt -> roomDeletedAt
 *   precomputed seconds: pickupDelaySec, talkTimeSec, totalElapsedSec,
 *     roomLifetimeSec, cleanupSec, sipLegSec, agentLegSec
 */

export { secondsBetween } from "@/lib/call-lifecycle"

/**
 * Wrap a set of timeline values under `{ lifecycle: {...} }`, dropping
 * undefined/null/empty entries. Returns `{}` when nothing remains so it can be
 * spread into a metadata object without adding an empty `lifecycle` key.
 */
export function lifecycleMetadata(input: Record<string, unknown>): { lifecycle?: Record<string, unknown> } {
  const lifecycle: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined && value !== null && value !== "") lifecycle[key] = value
  }
  return Object.keys(lifecycle).length ? { lifecycle } : {}
}
