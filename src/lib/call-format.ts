/**
 * Shared types, parsing, and formatting helpers for the calls CRM UI.
 * Pure functions — safe in both server and client components. The list view
 * and the detail view both read calls through these so display logic stays
 * consistent across the two screens.
 */

export type CallDirection = "inbound" | "outbound"
export type JsonRecord = Record<string, unknown>

export interface CallRow {
  id: number
  direction: CallDirection
  status: string
  room: string | null
  participantId: string | null
  participantIdentity: string | null
  sipCallId: string | null
  trunkId: string | null
  fromNumber: string | null
  toNumber: string | null
  region: string | null
  durationSec: number | null
  disconnectReason: string | null
  error: string | null
  customerId: string | null
  customerName: string | null
  customerPhone: string | null
  customerEmail: string | null
  customerCompany: string | null
  agentId: string | null
  agentName: string | null
  queueName: string | null
  campaignName: string | null
  vendorName: string | null
  language: string | null
  intent: string | null
  disposition: string | null
  priority: string | null
  sentiment: string | null
  summary: string | null
  notes: string | null
  costTotal: number | null
  currency: string | null
  tags: unknown
  flags: unknown
  transcript: unknown
  vendor: unknown
  costs: unknown
  latency: unknown
  quality: unknown
  recordings: unknown
  crm: unknown
  vendorData: unknown
  metadata: unknown
  createdAt: string
  updatedAt: string
  startedAt: string | null
  answeredAt: string | null
  endedAt: string | null
  waitDurationSec: number | null
  talkDurationSec: number | null
  totalDurationSec: number | null
  roomDurationSec: number | null
  cleanupDurationSec: number | null
  callerDurationSec: number | null
  agentDurationSec: number | null
}

export interface CallStats {
  total: number
  costSum: number
  avgDurationSec: number
  durationSumSec: number
  live: number
  statusCounts: Record<string, number>
  directionCounts: Record<string, number>
}

export interface CallFacets {
  agents: string[]
  campaigns: string[]
  queues: string[]
}

export interface CallLifecycleEvent {
  ts: number
  source?: string | null
  event?: string | null
  participant?: string | null
}

export type Channel = "stt" | "llm" | "tts"

export const STATUS_OPTIONS = ["created", "ringing", "active", "completed", "failed", "no_answer", "busy", "canceled", "dropped"] as const
export const PRIORITY_OPTIONS = ["low", "normal", "medium", "high", "urgent"] as const
export const SENTIMENT_OPTIONS = ["positive", "neutral", "negative", "mixed"] as const

export const statusStyles: Record<string, string> = {
  created: "text-muted-foreground bg-muted ring-border",
  ringing: "text-warning bg-warning/10 ring-warning/20",
  active: "text-success bg-success/10 ring-success/20",
  completed: "text-chart-2 bg-chart-2/10 ring-chart-2/20",
  failed: "text-destructive bg-destructive/10 ring-destructive/20",
  no_answer: "text-destructive bg-destructive/10 ring-destructive/20",
  busy: "text-destructive bg-destructive/10 ring-destructive/20",
  canceled: "text-muted-foreground bg-muted ring-border",
  dropped: "text-warning bg-warning/10 ring-warning/20",
}

export const priorityStyles: Record<string, string> = {
  low: "text-muted-foreground bg-muted ring-border",
  normal: "text-chart-2 bg-chart-2/10 ring-chart-2/20",
  medium: "text-warning bg-warning/10 ring-warning/20",
  high: "text-destructive bg-destructive/10 ring-destructive/20",
  urgent: "text-destructive bg-destructive/15 ring-destructive/30",
}

export const sentimentStyles: Record<string, string> = {
  positive: "text-success bg-success/10 ring-success/20",
  neutral: "text-muted-foreground bg-muted ring-border",
  negative: "text-destructive bg-destructive/10 ring-destructive/20",
  mixed: "text-warning bg-warning/10 ring-warning/20",
}

export function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

export function asRecord(value: unknown): JsonRecord {
  return isRecord(value) ? value : {}
}

export function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  if (value === undefined || value === null || value === "") return []
  return [value]
}

export function recordArray(value: unknown): JsonRecord[] {
  return asArray(value).filter(isRecord)
}

export function stringValue(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim()
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return null
}

export function numberValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

export function firstString(record: JsonRecord, keys: string[]): string | null {
  for (const key of keys) {
    const direct = stringValue(record[key])
    if (direct) return direct
    if (!key.includes(".")) continue
    let cursor: unknown = record
    for (const part of key.split(".")) {
      if (!isRecord(cursor)) { cursor = undefined; break }
      cursor = cursor[part]
    }
    const nested = stringValue(cursor)
    if (nested) return nested
  }
  return null
}

export function firstNumber(record: JsonRecord, keys: string[]): number | null {
  for (const key of keys) {
    const direct = numberValue(record[key])
    if (direct !== null) return direct
    if (!key.includes(".")) continue
    let cursor: unknown = record
    for (const part of key.split(".")) {
      if (!isRecord(cursor)) { cursor = undefined; break }
      cursor = cursor[part]
    }
    const nested = numberValue(cursor)
    if (nested !== null) return nested
  }
  return null
}

export function fmtDuration(sec: number | null): string {
  if (!sec || sec <= 0) return "-"
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h}h ${m}m`
  return m > 0 ? `${m}m ${s}s` : `${s}s`
}

export function fmtDurationExact(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec) || sec < 0) return "-"
  const rounded = Math.round(sec)
  if (rounded === 0) return "0s"
  return fmtDuration(rounded)
}

function dateMs(value: string | Date | null | undefined): number | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  const ms = d.getTime()
  return Number.isNaN(ms) ? null : ms
}

function eventMs(event: CallLifecycleEvent | undefined): number | null {
  return event && Number.isFinite(event.ts) ? event.ts * 1000 : null
}

function isSipIdentity(value: string | null | undefined): boolean {
  return Boolean(value && /^sip[_-]/i.test(value))
}

function isSipEvent(event: CallLifecycleEvent, call: Pick<CallRow, "participantIdentity">): boolean {
  return event.source === "sip" || event.participant === call.participantIdentity || isSipIdentity(event.participant)
}

function firstEventMs(
  events: CallLifecycleEvent[],
  predicate: (event: CallLifecycleEvent) => boolean,
): number | null {
  return eventMs(events.find(predicate))
}

function lastEventMs(
  events: CallLifecycleEvent[],
  predicate: (event: CallLifecycleEvent) => boolean,
): number | null {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    if (predicate(events[i])) return eventMs(events[i])
  }
  return null
}

function lifecycleDateMs(call: CallRow, key: string): number | null {
  const lifecycle = asRecord(asRecord(call.metadata).lifecycle)
  return dateMs(stringValue(lifecycle[key]))
}

function durationBetween(startMs: number | null, endMs: number | null): number | null {
  if (startMs === null || endMs === null) return null
  return Math.max(0, Math.round((endMs - startMs) / 1000))
}

export function callLifecycleMetrics(call: CallRow, now = Date.now(), events: CallLifecycleEvent[] = []) {
  const roomStartedMs = lifecycleDateMs(call, "roomStartedAt")
    ?? firstEventMs(events, (event) => event.event === "room_started")
  const sipJoinedMs = lifecycleDateMs(call, "sipJoinedAt")
    ?? lifecycleDateMs(call, "callerJoinedAt")
    ?? firstEventMs(events, (event) => event.event === "participant_joined" && isSipEvent(event, call))
  const agentJoinedMs = lifecycleDateMs(call, "agentJoinedAt")
    ?? firstEventMs(events, (event) => event.event === "participant_joined" && !isSipEvent(event, call))
  const firstCallerMediaMs = lifecycleDateMs(call, "firstCallerMediaAt")
    ?? firstEventMs(events, (event) => event.event === "track_published" && isSipEvent(event, call))
  const firstAgentMediaMs = lifecycleDateMs(call, "firstAgentMediaAt")
    ?? firstEventMs(events, (event) => event.event === "track_published" && !isSipEvent(event, call))
  const sipLeftMs = lifecycleDateMs(call, "sipLeftAt")
    ?? lifecycleDateMs(call, "callerLeftAt")
    ?? lastEventMs(events, (event) => event.event === "participant_left" && isSipEvent(event, call))
  const agentLeftMs = lifecycleDateMs(call, "agentLeftAt")
    ?? lastEventMs(events, (event) => event.event === "participant_left" && !isSipEvent(event, call))
  const roomFinishedMs = lifecycleDateMs(call, "roomFinishedAt")
    ?? lastEventMs(events, (event) => event.event === "room_finished")
  const roomDeletedMs = lifecycleDateMs(call, "roomDeletedAt")
    ?? lastEventMs(events, (event) => event.event === "call.room.deleted")

  const rowStartedMs = dateMs(call.startedAt) ?? dateMs(call.createdAt)
  const startedMs = call.direction === "inbound"
    ? (sipJoinedMs ?? rowStartedMs ?? roomStartedMs)
    : (rowStartedMs ?? sipJoinedMs ?? roomStartedMs)
  const rowAnsweredMs = dateMs(call.answeredAt)
  const answeredMs = call.direction === "inbound"
    ? (agentJoinedMs ?? (rowAnsweredMs !== null && startedMs !== null && rowAnsweredMs > startedMs ? rowAnsweredMs : null))
    : (rowAnsweredMs ?? sipJoinedMs ?? agentJoinedMs)
  const endedMs = dateMs(call.endedAt) ?? sipLeftMs ?? agentLeftMs ?? roomFinishedMs
  const isOpen = STATUS_OPTIONS.includes(call.status as (typeof STATUS_OPTIONS)[number])
    && !["completed", "failed", "no_answer", "busy", "canceled", "dropped"].includes(call.status)
  const endOrNow = endedMs ?? (isOpen ? now : null)

  const pickupDelaySec = call.waitDurationSec ?? durationBetween(startedMs, answeredMs)
  const talkTimeSec = call.talkDurationSec
    ?? (answeredMs !== null ? durationBetween(answeredMs, endedMs ?? now) : endedMs !== null ? 0 : null)
  const totalElapsedSec = call.totalDurationSec ?? durationBetween(startedMs, endOrNow)
  const roomLifetimeSec = call.roomDurationSec ?? durationBetween(roomStartedMs, roomFinishedMs ?? endOrNow)
  const sipLegSec = call.callerDurationSec ?? durationBetween(sipJoinedMs, sipLeftMs ?? endedMs ?? (isOpen ? now : null))
  const agentLegSec = call.agentDurationSec ?? durationBetween(agentJoinedMs, agentLeftMs ?? endedMs ?? (isOpen ? now : null))
  const callerMediaLeadSec = durationBetween(sipJoinedMs, firstCallerMediaMs)
  const agentMediaLeadSec = durationBetween(agentJoinedMs, firstAgentMediaMs)
  const cleanupSec = call.cleanupDurationSec ?? durationBetween(endedMs, roomDeletedMs)

  return {
    pickupDelaySec,
    talkTimeSec,
    totalElapsedSec,
    roomLifetimeSec,
    sipLegSec,
    agentLegSec,
    callerMediaLeadSec,
    agentMediaLeadSec,
    cleanupSec,
    timestamps: {
      roomStartedAt: roomStartedMs ? new Date(roomStartedMs).toISOString() : null,
      callerJoinedAt: sipJoinedMs ? new Date(sipJoinedMs).toISOString() : null,
      agentJoinedAt: agentJoinedMs ? new Date(agentJoinedMs).toISOString() : null,
      answeredAt: answeredMs ? new Date(answeredMs).toISOString() : null,
      callerLeftAt: sipLeftMs ? new Date(sipLeftMs).toISOString() : null,
      agentLeftAt: agentLeftMs ? new Date(agentLeftMs).toISOString() : null,
      roomFinishedAt: roomFinishedMs ? new Date(roomFinishedMs).toISOString() : null,
      roomDeletedAt: roomDeletedMs ? new Date(roomDeletedMs).toISOString() : null,
    },
  }
}

export function fmtMs(ms: number | null): string {
  if (ms === null || ms <= 0) return "-"
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)}s`
  return `${Math.round(ms)}ms`
}

export function fmtDate(value: string | null | undefined): string {
  if (!value) return "-"
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleString()
}

export function fmtRelative(value: string | null | undefined): string {
  if (!value) return "-"
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return "-"
  const diff = Date.now() - d.getTime()
  const sec = Math.round(diff / 1000)
  if (sec < 60) return "just now"
  const min = Math.round(sec / 60)
  if (min < 60) return `${min}m ago`
  const hr = Math.round(min / 60)
  if (hr < 24) return `${hr}h ago`
  const day = Math.round(hr / 24)
  if (day < 30) return `${day}d ago`
  return d.toLocaleDateString()
}

export function currencyFor(value: unknown): string {
  const record = asRecord(value)
  return firstString(record, ["currency", "costCurrency"]) || "USD"
}

export function fmtMoney(amount: number | null, currency = "USD"): string {
  if (amount === null || !Number.isFinite(amount)) return "-"
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 4 }).format(amount)
  } catch {
    return `${amount.toFixed(4)} ${currency}`
  }
}

function channelBlock(value: unknown, channel: Channel): JsonRecord {
  return asRecord(asRecord(value)[channel])
}

export function channelAmount(value: unknown, channel: Channel): number | null {
  const root = asRecord(value)
  const block = channelBlock(value, channel)
  return numberValue(block.amount) ?? numberValue(block.cost) ?? firstNumber(root, [`${channel}Cost`, `${channel}_cost`, `${channel}.amount`, `${channel}.cost`])
}

export function channelTime(value: unknown, channel: Channel): number | null {
  const root = asRecord(value)
  const block = channelBlock(value, channel)
  return numberValue(block.durationMs) ?? numberValue(block.ms) ?? firstNumber(root, [`${channel}Ms`, `${channel}DurationMs`, `latency.${channel}Ms`])
}

export function channelVendor(value: unknown, channel: Channel): string | null {
  const root = asRecord(value)
  const block = channelBlock(value, channel)
  return firstString(block, ["vendor", "provider", "name", "model"]) || firstString(root, [`vendor.${channel}`, `vendors.${channel}`, `${channel}Vendor`])
}

export function transcriptRows(call: CallRow): JsonRecord[] {
  return recordArray(call.transcript)
}

export function aggregateChannel(call: CallRow, channel: Channel): number | null {
  const explicit = channelAmount(call.costs, channel)
  if (explicit !== null) return explicit
  const values = transcriptRows(call).map((message) => channelAmount(message.costs, channel)).filter((n): n is number => n !== null)
  return values.length ? values.reduce((sum, value) => sum + value, 0) : null
}

export function totalCost(call: CallRow): number | null {
  if (typeof call.costTotal === "number" && Number.isFinite(call.costTotal)) return call.costTotal
  const costs = asRecord(call.costs)
  const explicit = numberValue(costs.total) ?? numberValue(costs.amount)
  if (explicit !== null) return explicit
  const channels = (["stt", "llm", "tts"] as const).map((channel) => aggregateChannel(call, channel)).filter((n): n is number => n !== null)
  return channels.length ? channels.reduce((sum, value) => sum + value, 0) : null
}

export function labelsFrom(value: unknown): string[] {
  return asArray(value).flatMap((item) => {
    const direct = stringValue(item)
    if (direct) return direct.split(",").map((v) => v.trim()).filter(Boolean)
    if (isRecord(item)) {
      const label = firstString(item, ["label", "name", "key", "type"])
      return label ? [label] : []
    }
    return []
  })
}

export function vendorFor(call: CallRow, channel: "telephony" | Channel): string {
  const vendor = asRecord(call.vendor)
  const costs = asRecord(call.costs)
  const channelFromCosts = channel === "telephony" ? null : channelVendor(costs, channel)
  return firstString(vendor, [channel, `providers.${channel}`]) || channelFromCosts || (channel === "telephony" ? call.vendorName : null) || "-"
}

export function qualityScore(call: CallRow): number | null {
  return firstNumber(asRecord(call.quality), ["score", "qaScore", "qualityScore", "csat"])
}

export function customerLabel(call: CallRow): string {
  return call.customerName || call.customerPhone || call.fromNumber || call.toNumber || "Unknown caller"
}

export function customerPhone(call: CallRow): string | null {
  return call.customerPhone || (call.direction === "inbound" ? call.fromNumber : call.toNumber)
}

export function splitList(value: string): string[] {
  return value.split(",").map((item) => item.trim()).filter(Boolean)
}
