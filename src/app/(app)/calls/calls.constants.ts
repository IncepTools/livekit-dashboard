import type { CallStats } from "@/lib/call-format"

export const SORT_OPTIONS: Array<{ value: string; labelKey: string }> = [
  { value: "createdAt:DESC", labelKey: "calls.sort.newest" },
  { value: "createdAt:ASC", labelKey: "calls.sort.oldest" },
  { value: "talkDurationSec:DESC", labelKey: "calls.sort.longestTalk" },
  { value: "waitDurationSec:DESC", labelKey: "calls.sort.longestWait" },
  { value: "totalDurationSec:DESC", labelKey: "calls.sort.longestElapsed" },
  { value: "costTotal:DESC", labelKey: "calls.sort.highestCost" },
  { value: "startedAt:DESC", labelKey: "calls.sort.recentlyStarted" },
]

export const COUNT_FORMATTER = new Intl.NumberFormat("en-US")

export const EMPTY_STATS: CallStats = {
  total: 0,
  costSum: 0,
  avgDurationSec: 0,
  durationSumSec: 0,
  live: 0,
  statusCounts: {},
  directionCounts: {},
}

export const EVENT_LABEL_KEYS: Record<string, string> = {
  participant_joined: "calls.event.participantJoined",
  participant_left: "calls.event.participantLeft",
  track_published: "calls.event.trackPublished",
  track_unpublished: "calls.event.trackUnpublished",
  room_started: "calls.event.roomStarted",
  room_finished: "calls.event.roomFinished",
  "call.outbound.created": "calls.event.outboundCreated",
  "call.outbound.ringing": "calls.event.outboundRinging",
  "call.outbound.failed": "calls.event.outboundFailed",
  "call.inbound.ringing": "calls.event.inboundRinging",
  "call.lifecycle.answered": "calls.event.lifecycleAnswered",
  "call.lifecycle.ended": "calls.event.lifecycleEnded",
  "call.agent.joined": "calls.event.agentJoined",
  "call.room.drained": "calls.event.roomDrained",
  "call.room.deleted": "calls.event.roomDeleted",
  "call.room.lifecycle_update_failed": "calls.event.roomLifecycleUpdateFailed",
  "call.room.participant_list_failed": "calls.event.roomParticipantListFailed",
  "call.hangup": "calls.event.hangup",
}
