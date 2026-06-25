/**
 * Shared repository input/match types. Kept in their own module so the domain
 * repos (calls, customers, messages) can reference them without import cycles.
 */

import type { CallDirection, CallStatus } from "@/lib/db/models/call"

export interface UpsertCallInput {
  direction: CallDirection
  status?: CallStatus
  room?: string | null
  participantId?: string | null
  participantIdentity?: string | null
  sipCallId?: string | null
  trunkId?: string | null
  fromNumber?: string | null
  toNumber?: string | null
  region?: string | null
  startedAt?: Date | null
  answeredAt?: Date | null
  endedAt?: Date | null
  durationSec?: number | null
  waitDurationSec?: number | null
  talkDurationSec?: number | null
  totalDurationSec?: number | null
  roomDurationSec?: number | null
  cleanupDurationSec?: number | null
  callerDurationSec?: number | null
  agentDurationSec?: number | null
  disconnectReason?: string | null
  error?: string | null
  customerId?: string | null
  customerName?: string | null
  customerPhone?: string | null
  customerEmail?: string | null
  customerCompany?: string | null
  agentId?: string | null
  queueName?: string | null
  campaignName?: string | null
  vendorName?: string | null
  vendor?: unknown
  language?: string | null
  intent?: string | null
  disposition?: string | null
  priority?: string | null
  sentiment?: string | null
  summary?: string | null
  notes?: string | null
  tags?: unknown
  flags?: unknown
  transcript?: unknown
  costs?: unknown
  latency?: unknown
  quality?: unknown
  recordings?: unknown
  crm?: unknown
  metadata?: unknown
}

export type CallMatch = { id?: number | null; sipCallId?: string | null; room?: string | null; participantIdentity?: string | null }

export interface CallFilters {
  direction?: string | null
  status?: string | null
  priority?: string | null
  sentiment?: string | null
  agent?: string | null
  campaign?: string | null
  queue?: string | null
  from?: number | null // epoch seconds, createdAt >=
  to?: number | null // epoch seconds, createdAt <=
  q?: string | null
  live?: boolean | null // restrict to in-progress calls (created/ringing/active)
}

export const openCallStatuses = ["created", "ringing", "active"] as const

export function isOpenStatus(value: unknown): boolean {
  return typeof value === "string" && (openCallStatuses as readonly string[]).includes(value)
}
