/**
 * Repository layer over the Sequelize models — all event/call reads & writes
 * go through here so routes stay thin and the SQL stays in one place.
 */

import { randomUUID } from "node:crypto"
import { Op } from "sequelize"
import { db } from "./index"
import { generateCredentials } from "@/lib/agent-credentials"
import { summarizeCallCost, currencyOf } from "@/lib/call-crm"
import { normalizeDialNumber, phoneMatchVariants } from "@/lib/phone-number"
import type { EventLevel, EventSource } from "./models/webhook-event"
import type { CallDirection, CallStatus } from "./models/call"
import type { AgentAttrs } from "./models/agent"
import { env } from "@/env.mjs"

function logRecordedEvent(input: RecordEventInput): void {
  if (!env.LOG_DB_EVENTS) return
  const ts = new Date(input.ts * 1000).toISOString()
  const label = `${input.source}.${input.event}`
  const message = input.message ? ` - ${input.message}` : ""
  const line = `[livekit-dashboard] ${ts} ${input.level.toUpperCase()} ${label}${message}`
  if (input.level === "error") console.error(line)
  else if (input.level === "warn") console.warn(line)
  else console.info(line)
}

// ---------- Webhook events ----------

export interface RecordEventInput {
  id: string
  ts: number
  source: EventSource
  level: EventLevel
  event: string
  room?: string | null
  participant?: string | null
  callId?: string | null
  sipCallId?: string | null
  message?: string | null
  raw?: unknown
}

export async function recordEvent(input: RecordEventInput): Promise<void> {
  const { WebhookEvent } = await db()
  await WebhookEvent.upsert({
    id: input.id,
    ts: input.ts,
    source: input.source,
    level: input.level,
    event: input.event,
    room: input.room ?? null,
    participant: input.participant ?? null,
    callId: input.callId ?? null,
    sipCallId: input.sipCallId ?? null,
    message: input.message ?? null,
    raw: input.raw ?? null,
  })
  logRecordedEvent(input)
}

export interface ListEventsOptions {
  page?: number
  pageSize?: number
  level?: string | null
  source?: string | null
  room?: string | null
  participant?: string | null
  event?: string | null
  q?: string | null
  sinceTs?: number | null
}

export async function listEvents(opts: ListEventsOptions = {}) {
  const { WebhookEvent } = await db()
  const page = Math.max(1, opts.page ?? 1)
  const pageSize = Math.min(200, Math.max(1, opts.pageSize ?? 50))

  const where: Record<string, unknown> = {}
  if (opts.level && opts.level !== "all") where.level = opts.level
  if (opts.source && opts.source !== "all") where.source = opts.source
  if (opts.room && opts.room !== "all") where.room = opts.room
  if (opts.participant) where.participant = opts.participant
  if (opts.event && opts.event !== "all") where.event = opts.event
  if (opts.sinceTs) where.ts = { [Op.gte]: opts.sinceTs }
  if (opts.q) {
    const like = `%${opts.q}%`
    where[Op.or as unknown as string] = [
      { event: { [Op.like]: like } },
      { room: { [Op.like]: like } },
      { participant: { [Op.like]: like } },
      { message: { [Op.like]: like } },
    ]
  }

  const { rows, count } = await WebhookEvent.findAndCountAll({
    where,
    order: [["ts", "DESC"], ["created_at", "DESC"]],
    limit: pageSize,
    offset: (page - 1) * pageSize,
  })

  return {
    events: rows.map((r) => r.toJSON()),
    total: count,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(count / pageSize)),
  }
}

export async function clearEvents(): Promise<void> {
  const { WebhookEvent } = await db()
  await WebhookEvent.destroy({ where: {}, truncate: true })
}

/** Delete events older than the retention window (seconds). */
export async function pruneEvents(retainSeconds: number): Promise<void> {
  const { WebhookEvent } = await db()
  const cutoff = Math.floor(Date.now() / 1000) - Math.max(0, retainSeconds)
  await WebhookEvent.destroy({ where: { ts: { [Op.lt]: cutoff } } })
}

export async function eventFacets() {
  const { WebhookEvent } = await db()
  const distinct = async (col: string) => {
    const rows = await WebhookEvent.findAll({
      attributes: [col],
      group: [col],
      order: [[col, "ASC"]],
      limit: 200,
      raw: true,
    })
    return rows.map((r) => (r as unknown as Record<string, unknown>)[col]).filter((v): v is string => Boolean(v))
  }
  const [rooms, eventTypes, sources] = await Promise.all([
    distinct("room"),
    distinct("event"),
    distinct("source"),
  ])
  return { rooms, eventTypes, sources, participants: [] as string[] }
}

export async function eventCountsSince(windowSeconds: number) {
  const { WebhookEvent } = await db()
  const since = Math.floor(Date.now() / 1000) - Math.max(0, windowSeconds)
  const rows = (await WebhookEvent.findAll({
    attributes: ["level", [WebhookEvent.sequelize!.fn("COUNT", "*"), "c"]],
    where: { ts: { [Op.gte]: since } },
    group: ["level"],
    raw: true,
  })) as unknown as Array<{ level: string; c: number }>
  const out = { info: 0, warn: 0, error: 0 }
  for (const r of rows) if (r.level in out) (out as Record<string, number>)[r.level] = Number(r.c) || 0
  return out
}

// ---------- Calls ----------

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

const jsonMergeFields = ["metadata", "vendor", "costs", "latency", "quality", "crm"] as const
const jsonArrayMergeFields = ["tags", "flags"] as const
// Identity columns are captured once and must not be wiped by a later event that
// arrives without SIP attributes (a common LiveKit timing race). A null/empty
// incoming value for these is treated as "no update", never an overwrite.
const stickyIdentityFields = ["sipCallId", "trunkId", "fromNumber", "toNumber", "participantId", "participantIdentity", "region", "room"] as const

type JsonRecord = Record<string, unknown>

function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function stripUndefined<T extends Record<string, unknown>>(input: T): Partial<T> {
  const out: Partial<T> = {}
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) out[key as keyof T] = value as T[keyof T]
  }
  return out
}

/** Drop sticky identity fields whose incoming value is empty so a later
 *  attribute-less event cannot wipe a value captured earlier. Mutates `next`. */
function dropEmptyStickyFields(next: Record<string, unknown>, rowJson: JsonRecord): void {
  for (const field of stickyIdentityFields) {
    if (!(field in next)) continue
    const incoming = next[field]
    const isEmpty = incoming === null || incoming === ""
    const existing = rowJson[field]
    const hasExisting = existing !== null && existing !== undefined && existing !== ""
    if (isEmpty && hasExisting) delete next[field]
  }
}

function deepMerge(existing: unknown, incoming: unknown): unknown {
  if (incoming === undefined) return existing
  if (incoming === null) return existing ?? null
  if (!isRecord(existing) || !isRecord(incoming)) return incoming
  const out: JsonRecord = { ...existing }
  for (const [key, value] of Object.entries(incoming)) {
    out[key] = deepMerge(out[key], value)
  }
  return out
}

function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  if (value === undefined || value === null) return []
  return [value]
}

function itemKey(value: unknown): string {
  if (isRecord(value)) {
    const id = value.id ?? value.messageId ?? value.sid ?? value.key ?? value.label ?? value.name
    if (id) return String(id)
    const at = value.at ?? value.ts ?? value.time ?? value.createdAt
    const text = value.text ?? value.content ?? value.message
    const role = value.role ?? value.speaker
    if (at || text || role) return `${String(at ?? "")}|${String(role ?? "")}|${String(text ?? "")}`
  }
  return JSON.stringify(value)
}

function mergeArray(existing: unknown, incoming: unknown): unknown[] {
  const out = asArray(existing)
  const seen = new Set(out.map(itemKey))
  for (const item of asArray(incoming)) {
    const key = itemKey(item)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(item)
  }
  return out
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && value.trim()) {
    const n = Number(value)
    if (Number.isFinite(n)) return n
  }
  return null
}
function str(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim()
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return null
}
function rec(value: unknown): JsonRecord {
  return isRecord(value) ? value : {}
}

const customerProfileFields = ["customerId", "customerName", "customerPhone", "customerEmail", "customerCompany"] as const
const openCallStatuses = ["created", "ringing", "active"] as const

function isOpenStatus(value: unknown): boolean {
  return typeof value === "string" && (openCallStatuses as readonly string[]).includes(value)
}

function normalizeCustomerPhone(value: unknown): string | null {
  const phone = str(value)
  if (!phone) return null
  const normalized = normalizeDialNumber(phone)
  return normalized.ok ? normalized.value : phone
}

function stripCustomerProfileFields<T extends Partial<UpsertCallInput>>(patch: T): T {
  const out = { ...patch }
  for (const field of customerProfileFields) delete out[field]
  return out
}

function callWithRelations(row: Record<string, unknown>): Record<string, unknown> {
  let out = row
  const customer = rec(row.customer)
  if (Object.keys(customer).length) {
    out = {
      ...out,
      customerRefId: num(customer.id) ?? row.customerRefId ?? null,
      customerId: str(customer.externalId),
      customerName: str(customer.name),
      customerPhone: str(customer.phone),
      customerEmail: str(customer.email),
      customerCompany: str(customer.company),
      customer,
    }
  }
  const agent = rec(row.agent)
  if (Object.keys(agent).length) {
    out = {
      ...out,
      agentName: str(agent.name),
      agent: { uuid: agent.uuid, name: agent.name, email: agent.email, status: agent.status },
    }
  }
  const vendorData = rec(row.vendorData)
  if (Object.keys(vendorData).length) out = { ...out, vendorData }
  return out
}

/** Merge only the call-level JSON aggregates + array tags/flags onto the row. */
function mergeCallPatch(rowJson: JsonRecord | null, patch: Partial<UpsertCallInput>): Partial<UpsertCallInput> {
  const next = stripUndefined(patch as Record<string, unknown>) as Partial<UpsertCallInput>
  if (!rowJson) return next
  dropEmptyStickyFields(next as Record<string, unknown>, rowJson)
  for (const field of jsonMergeFields) {
    if (field in next) next[field] = deepMerge(rowJson[field], next[field])
  }
  for (const field of jsonArrayMergeFields) {
    if (field in next) next[field] = mergeArray(rowJson[field], next[field])
  }
  return next
}

function dateMs(value: unknown): number | null {
  if (value instanceof Date) {
    const ms = value.getTime()
    return Number.isNaN(ms) ? null : ms
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 1e12 ? value : value * 1000
  }
  if (typeof value === "string" && value.trim()) {
    const ms = Date.parse(value)
    return Number.isNaN(ms) ? null : ms
  }
  return null
}

function secBetween(startMs: number | null, endMs: number | null): number | null {
  if (startMs === null || endMs === null) return null
  return Math.max(0, Math.round((endMs - startMs) / 1000))
}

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

function setComputedDuration(patch: Record<string, unknown>, key: string, value: number | null): void {
  if (patch[key] !== undefined || value === null) return
  patch[key] = value
}

function applyLifecycleDurations<T extends Record<string, unknown>>(patch: T, rowJson: JsonRecord | null): T {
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

// ---- Customers ----

interface CustomerProfile {
  phone: string
  name?: string | null
  email?: string | null
  company?: string | null
  externalId?: string | null
}

/** Find-or-create a customer by phone, filling in any newly-known profile fields. */
export async function upsertCustomer(profile: CustomerProfile, opts: { overwrite?: boolean } = {}) {
  if (!profile.phone) return null
  const { Customer } = await db()
  const [row] = await Customer.findOrCreate({
    where: { phone: profile.phone },
    defaults: {
      phone: profile.phone,
      name: profile.name ?? null,
      email: profile.email ?? null,
      company: profile.company ?? null,
      externalId: profile.externalId ?? null,
    } as never,
  })
  // Webhooks fill only blank fields (never clobber); explicit UI edits overwrite.
  const fill: Record<string, unknown> = {}
  const take = (value: string | null | undefined, current: unknown) =>
    Boolean(value) && (opts.overwrite ? value !== current : !current)
  if (take(profile.name, row.get("name"))) fill.name = profile.name
  if (take(profile.email, row.get("email"))) fill.email = profile.email
  if (take(profile.company, row.get("company"))) fill.company = profile.company
  if (take(profile.externalId, row.get("externalId"))) fill.externalId = profile.externalId
  if (Object.keys(fill).length) await row.update(fill as never)
  return row
}

/** Recompute a customer's rollups from their calls (one grouped query). */
export async function recomputeCustomerStats(customerRefId: number): Promise<void> {
  const { Call, Customer } = await db()
  const seq = Call.sequelize!
  const fn = seq.fn.bind(seq), col = seq.col.bind(seq), lit = seq.literal.bind(seq)
  const agg = (await Call.findOne({
    where: { customerRefId },
    attributes: [
      [fn("COUNT", col("id")), "calls"],
      [fn("SUM", col("cost_total")), "costSum"],
      [fn("SUM", lit("COALESCE(talk_duration_sec, duration_sec)")), "durationSum"],
      [fn("SUM", lit("CASE WHEN direction = 'inbound' THEN 1 ELSE 0 END")), "inbound"],
      [fn("SUM", lit("CASE WHEN direction = 'outbound' THEN 1 ELSE 0 END")), "outbound"],
      [fn("SUM", lit("CASE WHEN sentiment = 'negative' THEN 1 ELSE 0 END")), "negative"],
      [fn("MAX", col("created_at")), "lastCallAt"],
      [fn("MIN", col("created_at")), "firstCallAt"],
    ],
    raw: true,
  })) as unknown as Record<string, unknown> | null
  if (!agg) return
  await Customer.update(
    {
      callCount: Number(agg.calls) || 0,
      costSum: Number(agg.costSum) || 0,
      durationSum: Number(agg.durationSum) || 0,
      inboundCount: Number(agg.inbound) || 0,
      outboundCount: Number(agg.outbound) || 0,
      negativeCount: Number(agg.negative) || 0,
      lastCallAt: agg.lastCallAt ? new Date(agg.lastCallAt as string) : null,
      firstCallAt: agg.firstCallAt ? new Date(agg.firstCallAt as string) : null,
    } as never,
    { where: { id: customerRefId } },
  )
}

// ---- Messages & recordings (normalized children) ----

function messageRowFrom(callId: number, idx: number, msg: JsonRecord) {
  const costs = rec(msg.costs)
  const latency = rec(msg.latency)
  const vendor = rec(msg.vendor)
  const stt = rec(costs.stt), llm = rec(costs.llm), tts = rec(costs.tts)
  return {
    callId,
    idx,
    externalId: str(msg.id),
    at: typeof msg.at === "string" || msg.at instanceof Date ? new Date(msg.at as string) : null,
    role: str(msg.role),
    speaker: str(msg.speaker),
    text: str(msg.text) ?? "",
    sentiment: str(msg.sentiment),
    intent: str(msg.intent),
    language: str(msg.language),
    model: str(msg.model),
    tokens: num(msg.tokens),
    currency: str(costs.currency),
    sttCost: num(stt.amount) ?? num(stt.cost),
    sttMs: num(stt.durationMs) ?? num(latency.sttMs),
    sttVendor: str(stt.vendor) ?? str(vendor.stt),
    llmCost: num(llm.amount) ?? num(llm.cost),
    llmMs: num(llm.durationMs) ?? num(latency.llmMs) ?? num(latency.firstTokenMs),
    llmVendor: str(llm.vendor) ?? str(vendor.llm),
    ttsCost: num(tts.amount) ?? num(tts.cost),
    ttsMs: num(tts.durationMs) ?? num(latency.ttsMs),
    ttsVendor: str(tts.vendor) ?? str(vendor.tts),
  }
}

function msgKey(m: { externalId?: string | null; at?: unknown; role?: string | null; text?: string | null }): string {
  if (m.externalId) return `id:${m.externalId}`
  return `k:${String(m.at ?? "")}|${m.role ?? ""}|${(m.text ?? "").slice(0, 80)}`
}

async function persistMessages(callId: number, transcript: unknown): Promise<number> {
  const items = asArray(transcript).filter(isRecord)
  if (!items.length) return 0
  const { CallMessage } = await db()
  const existing = (await CallMessage.findAll({ where: { callId }, attributes: ["externalId", "at", "role", "text"], raw: true })) as unknown as Array<Record<string, unknown>>
  const seen = new Set(existing.map((e) => msgKey({ externalId: e.externalId as string, at: e.at, role: e.role as string, text: e.text as string })))
  let idx = existing.length
  const rows: ReturnType<typeof messageRowFrom>[] = []
  for (const item of items) {
    const row = messageRowFrom(callId, idx, item)
    const key = msgKey(row)
    if (seen.has(key)) continue
    seen.add(key)
    idx += 1
    rows.push(row)
  }
  if (rows.length) await CallMessage.bulkCreate(rows as never)
  return rows.length
}

async function persistRecordings(callId: number, recordings: unknown): Promise<number> {
  const items = asArray(recordings).filter(isRecord)
  if (!items.length) return 0
  const { CallRecording } = await db()
  const existing = (await CallRecording.findAll({ where: { callId }, attributes: ["url"], raw: true })) as unknown as Array<{ url: string | null }>
  const seen = new Set(existing.map((e) => e.url ?? ""))
  const rows = items
    .map((r) => ({
      callId,
      url: str(r.url),
      kind: str(r.kind),
      mimeType: str(r.mimeType),
      durationSec: num(r.durationSec),
      sizeBytes: num(r.sizeBytes),
      egressId: str(r.egressId),
      startedAt: typeof r.startedAt === "string" ? new Date(r.startedAt) : null,
    }))
    .filter((r) => r.url && !seen.has(r.url))
  if (rows.length) await CallRecording.bulkCreate(rows as never)
  return rows.length
}

export async function upsertVendorCallData(callId: number, input: Record<string, unknown>) {
  const { VendorCallData } = await db()
  const next = stripUndefined({
    callId,
    vendorCallId: str(input.vendorCallId),
    agentVendorId: str(input.agentVendorId),
    agentName: str(input.agentName),
    agentUniqueId: str(input.agentUniqueId),
    agentPhoneNumber: str(input.agentPhoneNumber),
    phoneName: str(input.phoneName),
    userName: str(input.userName),
    apiKey: str(input.apiKey),
    campaignStatus: str(input.campaignStatus),
    fallbackRule: str(input.fallbackRule),
    transferType: str(input.transferType),
    transferredTo: str(input.transferredTo),
    participantAgentName: str(input.participantAgentName),
    participantNumber: str(input.participantNumber),
    pickupTime: str(input.pickupTime),
    exitStatus: str(input.exitStatus),
    dialCount: str(input.dialCount),
    dialDid: str(input.dialDid),
    uui: str(input.uui),
    wrapUpDuration: str(input.wrapUpDuration),
    holdDuration: str(input.holdDuration),
    confDuration: str(input.confDuration),
    audioFile: str(input.audioFile),
    callerConfAudioFile: str(input.callerConfAudioFile),
    raw: input.raw ?? null,
  })
  const existing = await VendorCallData.findOne({ where: { callId } })
  if (existing) {
    await existing.update(next as never)
    return existing.toJSON()
  }
  const created = await VendorCallData.create(next as never)
  return created.toJSON()
}

/** Recompute a call's denormalized cost_total from its message rows + call-level JSON. */
async function recomputeCallCostTotal(callId: number, callJson: JsonRecord): Promise<{ costTotal: number | null; currency: string | null }> {
  const { CallMessage } = await db()
  const msgs = (await CallMessage.findAll({ where: { callId }, attributes: ["sttCost", "llmCost", "ttsCost", "currency"], raw: true })) as unknown as Array<Record<string, unknown>>
  const messageSum = msgs.reduce((s, m) => s + (Number(m.sttCost) || 0) + (Number(m.llmCost) || 0) + (Number(m.ttsCost) || 0), 0)
  const callLevel = summarizeCallCost(callJson.costs, [])
  const total = callLevel ?? (messageSum > 0 ? messageSum : null)
  const currency = currencyOf(callJson.costs) || (msgs.find((m) => m.currency)?.currency as string) || null
  return { costTotal: total, currency }
}

type CallMatch = { id?: number | null; sipCallId?: string | null; room?: string | null; participantIdentity?: string | null }

async function findCallRow(match: CallMatch) {
  const { Call } = await db()
  if (match.id) {
    const byPk = await Call.findByPk(match.id)
    if (byPk) return byPk
  }
  if (match.sipCallId) {
    const byId = await Call.findOne({ where: { sipCallId: match.sipCallId } })
    if (byId) return byId
  }
  if (match.room && match.participantIdentity) {
    return Call.findOne({ where: { room: match.room, participantIdentity: match.participantIdentity }, order: [["created_at", "DESC"]] })
  }
  return null
}

export async function findCallByMatch(match: { sipCallId?: string | null; room?: string | null; participantIdentity?: string | null }) {
  const row = await findCallRow(match)
  return row ? (row.toJSON() as unknown as Record<string, unknown>) : null
}

function timeDistanceMs(call: JsonRecord, target: Date): number {
  const targetMs = target.getTime()
  const values = [call.startedAt, call.endedAt, call.createdAt]
    .map(dateMs)
    .filter((ms): ms is number => ms !== null)
  if (!values.length) return Number.POSITIVE_INFINITY
  return Math.min(...values.map((ms) => Math.abs(ms - targetMs)))
}

export async function findCallForVendorPhoneTime(input: {
  phone?: string | null
  fromNumber?: string | null
  toNumber?: string | null
  startedAt?: Date | string | null
  endedAt?: Date | string | null
  windowMinutes?: number
}): Promise<Record<string, unknown> | null> {
  const { Call, Customer } = await db()
  const rawPhone = str(input.phone ?? input.fromNumber ?? input.toNumber)
  if (!rawPhone) return null
  // Match across every stored representation (+91 / 91 / 0 / bare / sip-uri).
  const phones = phoneMatchVariants(rawPhone)
  if (!phones.length) return null
  const targetStartMs = dateMs(input.startedAt)
  const targetEndMs = dateMs(input.endedAt)
  const target = targetStartMs !== null ? new Date(targetStartMs) : targetEndMs !== null ? new Date(targetEndMs) : null
  const windowMs = Math.max(5, input.windowMinutes ?? 45) * 60 * 1000
  const where: Record<string, unknown> = {
    [Op.or as unknown as string]: [
      { fromNumber: { [Op.in]: phones } },
      { toNumber: { [Op.in]: phones } },
      { "$customer.phone$": { [Op.in]: phones } },
    ],
  }
  if (target) {
    const lower = new Date(target.getTime() - windowMs)
    const upper = new Date(target.getTime() + windowMs)
    where[Op.and as unknown as string] = [{
      [Op.or]: [
        { startedAt: { [Op.between]: [lower, upper] } },
        { endedAt: { [Op.between]: [lower, upper] } },
        { createdAt: { [Op.between]: [lower, upper] } },
      ],
    }]
  }
  const candidates = (await Call.findAll({
    where,
    include: [{ model: Customer, as: "customer", required: false }],
    order: [["created_at", "DESC"]],
    limit: target ? 25 : 5,
  })).map((row) => callWithRelations(row.toJSON() as unknown as Record<string, unknown>))
  if (!candidates.length) return null
  if (!target) return candidates[0]
  return candidates.sort((a, b) => timeDistanceMs(a, target) - timeDistanceMs(b, target))[0]
}

export async function findLatestCallByRoom(room: string, opts: { openOnly?: boolean } = {}) {
  const { Call } = await db()
  const where: Record<string, unknown> = { room }
  if (opts.openOnly) where.status = { [Op.in]: openCallStatuses }
  const row = await Call.findOne({
    where,
    order: [["created_at", "DESC"]],
  })
  return row ? (row.toJSON() as unknown as Record<string, unknown>) : null
}

/** Resolve (and denormalize) the customer for a call from phone + direction. */
async function resolveCustomer(patch: Partial<UpsertCallInput> & { direction?: CallDirection; customerRefId?: number }, rowJson: JsonRecord | null, opts: { overwrite?: boolean } = {}): Promise<void> {
  const { Customer } = await db()
  const existingCustomer = rowJson?.customerRefId
    ? await Customer.findByPk(rowJson.customerRefId as number, { raw: true }) as unknown as JsonRecord | null
    : null
  const direction = patch.direction ?? (rowJson?.direction as CallDirection) ?? "inbound"
  const phone = normalizeCustomerPhone(
    patch.customerPhone
    ?? (existingCustomer?.phone as string | null)
    ?? (direction === "inbound" ? (patch.fromNumber ?? (rowJson?.fromNumber as string | null)) : (patch.toNumber ?? (rowJson?.toNumber as string | null)))
    ?? null,
  )
  if (!phone) return
  const customer = await upsertCustomer({
    phone,
    name: patch.customerName ?? (existingCustomer?.name as string | null),
    email: patch.customerEmail ?? (existingCustomer?.email as string | null),
    company: patch.customerCompany ?? (existingCustomer?.company as string | null),
    externalId: patch.customerId ?? (existingCustomer?.externalId as string | null),
  }, opts)
  if (customer) {
    patch.customerRefId = customer.get("id") as number
  }
}

export async function createCall(input: UpsertCallInput) {
  const { Call } = await db()
  const patch = { ...input } as Partial<UpsertCallInput> & { direction: CallDirection; customerRefId?: number }
  await resolveCustomer(patch, null)
  const callFields = stripCustomerProfileFields(patch)
  const createFields = applyLifecycleDurations({
    ...callFields,
    direction: input.direction,
    status: input.status ?? "created",
    startedAt: input.startedAt ?? new Date(),
    costTotal: summarizeCallCost(input.costs, []) ?? null,
    currency: input.costs ? currencyOf(input.costs) : null,
  }, null)
  const row = await Call.create(createFields as never)
  if (patch.customerRefId) await recomputeCustomerStats(patch.customerRefId)
  return (await getCallById(row.get("id") as number)) ?? row.toJSON()
}

/** Match an existing call by SIP id or room+identity, else create it (lifecycle updates). */
export async function upsertCall(match: { sipCallId?: string | null; room?: string | null; participantIdentity?: string | null }, patch: Partial<UpsertCallInput> & { direction?: CallDirection }) {
  const { Call } = await db()
  const row = await findCallRow(match)
  const rowJson = row ? (row.toJSON() as unknown as JsonRecord) : null
  const next = { ...patch } as Partial<UpsertCallInput> & { direction?: CallDirection; customerRefId?: number }
  await resolveCustomer(next, rowJson)
  const stripped = stripUndefined(next as Record<string, unknown>)
  if (rowJson) dropEmptyStickyFields(stripped, rowJson)
  const callFields = applyLifecycleDurations(
    stripCustomerProfileFields(stripped as Partial<UpsertCallInput> & { direction?: CallDirection; customerRefId?: number }) as Record<string, unknown>,
    rowJson,
  )

  if (!row) {
    const createFields = applyLifecycleDurations({
      direction: next.direction ?? "inbound",
      status: next.status ?? "active",
      startedAt: next.startedAt ?? new Date(),
      sipCallId: match.sipCallId ?? null,
      room: match.room ?? null,
      participantIdentity: match.participantIdentity ?? null,
      ...callFields,
    }, null)
    const created = await Call.create(createFields as never)
    if (next.customerRefId) await recomputeCustomerStats(next.customerRefId)
    return (await getCallById(created.get("id") as number)) ?? created.toJSON()
  }
  const previousRefId = (row.get("customerRefId") as number | null) ?? null
  await row.update(callFields as never)
  const nextRefId = (row.get("customerRefId") as number | null) ?? null
  if (previousRefId && previousRefId !== nextRefId) await recomputeCustomerStats(previousRefId)
  if (nextRefId) await recomputeCustomerStats(nextRefId)
  return (await getCallById(row.get("id") as number)) ?? row.toJSON()
}

/**
 * Merge a webhook/CRM payload into the normalized schema: upserts the call row
 * (call-level fields + JSON aggregates), the customer, and appends any new
 * transcript messages / recordings, then refreshes denormalized rollups.
 */
export async function mergeCallData(
  match: CallMatch,
  patch: Partial<UpsertCallInput> & { direction?: CallDirection },
) {
  const { Call } = await db()
  // Pull the children out — they go to their own tables, not the call row.
  const { transcript, recordings, ...callFields } = patch
  const next = callFields as Partial<UpsertCallInput> & { direction?: CallDirection; customerRefId?: number }

  let row = await findCallRow(match)
  const rowJson = row ? (row.toJSON() as unknown as JsonRecord) : null
  await resolveCustomer(next, rowJson)
  const merged = applyLifecycleDurations(
    stripCustomerProfileFields(mergeCallPatch(rowJson, next)) as Record<string, unknown>,
    rowJson,
  )

  if (!row) {
    const createFields = applyLifecycleDurations({
      direction: next.direction ?? "inbound",
      status: next.status ?? "active",
      startedAt: next.startedAt ?? new Date(),
      sipCallId: match.sipCallId ?? null,
      room: match.room ?? null,
      participantIdentity: match.participantIdentity ?? null,
      ...merged,
    }, null)
    row = await Call.create(createFields as never)
  } else {
    await row.update(merged as never)
  }

  const callId = row.get("id") as number
  await persistMessages(callId, transcript)
  await persistRecordings(callId, recordings)

  const fresh = row.toJSON() as unknown as JsonRecord
  const { costTotal, currency } = await recomputeCallCostTotal(callId, fresh)
  await row.update({ costTotal, currency } as never)

  const customerRefId = (row.get("customerRefId") as number | null) ?? next.customerRefId ?? null
  if (customerRefId) await recomputeCustomerStats(customerRefId)

  return (await getCallById(callId)) ?? row.toJSON()
}

/** Rebuild the per-message transcript objects (the shape the UI expects) from rows. */
function assembleTranscript(rows: Array<Record<string, unknown>>): unknown[] {
  return rows.map((m) => {
    const currency = (m.currency as string) || undefined
    const channel = (cost: unknown, ms: unknown, vendor: unknown) => {
      const block: JsonRecord = {}
      if (cost !== null && cost !== undefined) block.amount = cost
      if (ms !== null && ms !== undefined) block.durationMs = ms
      if (vendor) block.vendor = vendor
      return Object.keys(block).length ? block : undefined
    }
    const costs: JsonRecord = {}
    if (currency) costs.currency = currency
    const stt = channel(m.sttCost, m.sttMs, m.sttVendor)
    const llm = channel(m.llmCost, m.llmMs, m.llmVendor)
    const tts = channel(m.ttsCost, m.ttsMs, m.ttsVendor)
    if (stt) costs.stt = stt
    if (llm) costs.llm = llm
    if (tts) costs.tts = tts
    return {
      id: m.externalId ?? m.id,
      at: m.at,
      role: m.role,
      speaker: m.speaker,
      text: m.text,
      sentiment: m.sentiment,
      intent: m.intent,
      language: m.language,
      model: m.model,
      tokens: m.tokens,
      costs: Object.keys(costs).length ? costs : undefined,
      latency: { sttMs: m.sttMs, llmMs: m.llmMs, ttsMs: m.ttsMs },
      vendor: { stt: m.sttVendor, llm: m.llmVendor, tts: m.ttsVendor },
    }
  })
}

/** Load a call and reassemble its transcript + recordings from the child tables. */
export async function getCallById(id: number): Promise<Record<string, unknown> | null> {
  const { Call, Customer, CallMessage, CallRecording, Agent, VendorCallData } = await db()
  const row = await Call.findByPk(id, {
    include: [
      { model: Customer, as: "customer", required: false },
      { model: Agent, as: "agent", required: false, attributes: ["uuid", "name", "email", "status"] },
      { model: VendorCallData, as: "vendorData", required: false },
    ],
  })
  if (!row) return null
  const [messages, recordings] = await Promise.all([
    CallMessage.findAll({ where: { callId: id }, order: [["idx", "ASC"], ["id", "ASC"]], raw: true }) as unknown as Promise<Array<Record<string, unknown>>>,
    CallRecording.findAll({ where: { callId: id }, order: [["id", "ASC"]], raw: true }) as unknown as Promise<Array<Record<string, unknown>>>,
  ])
  return {
    ...callWithRelations(row.toJSON() as unknown as Record<string, unknown>),
    transcript: assembleTranscript(messages),
    recordings: recordings.map((r) => ({
      url: r.url, kind: r.kind, mimeType: r.mimeType, durationSec: r.durationSec, sizeBytes: r.sizeBytes, egressId: r.egressId, startedAt: r.startedAt,
    })),
  }
}

export async function updateCallById(id: number, patch: Partial<UpsertCallInput>, _opts: { mergeJson?: boolean } = {}) {
  const { Call } = await db()
  const row = await Call.findByPk(id)
  if (!row) return null
  // Children aren't editable through this path; never write them to the row.
  const { transcript: _t, recordings: _r, ...fields } = patch
  const rowJson = row.toJSON() as unknown as JsonRecord
  const next = stripUndefined(fields as Record<string, unknown>) as Partial<UpsertCallInput> & { customerRefId?: number }
  const previousRefId = (row.get("customerRefId") as number | null) ?? null
  await resolveCustomer(next, rowJson, { overwrite: true })
  const updateFields = applyLifecycleDurations(stripCustomerProfileFields(next) as Record<string, unknown>, rowJson)
  await row.update(updateFields as never)
  const refId = (row.get("customerRefId") as number | null) ?? null
  if (previousRefId && previousRefId !== refId) await recomputeCustomerStats(previousRefId)
  if (refId) await recomputeCustomerStats(refId)
  return getCallById(id)
}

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

const SORTABLE: Record<string, string> = {
  createdAt: "created_at",
  startedAt: "started_at",
  durationSec: "duration_sec",
  waitDurationSec: "wait_duration_sec",
  talkDurationSec: "talk_duration_sec",
  totalDurationSec: "total_duration_sec",
  costTotal: "cost_total",
}

function buildCallWhere(opts: CallFilters): Record<string, unknown> {
  const where: Record<string, unknown> = {}
  if (opts.direction && opts.direction !== "all") where.direction = opts.direction
  if (opts.live) where.status = { [Op.in]: openCallStatuses }
  else if (opts.status && opts.status !== "all") where.status = opts.status
  if (opts.priority && opts.priority !== "all") where.priority = opts.priority
  if (opts.sentiment && opts.sentiment !== "all") where.sentiment = opts.sentiment
  if (opts.agent && opts.agent !== "all") where["$agent.name$"] = opts.agent
  if (opts.campaign && opts.campaign !== "all") where.campaignName = opts.campaign
  if (opts.queue && opts.queue !== "all") where.queueName = opts.queue
  const createdAt: Record<symbol, Date> = {}
  if (opts.from) createdAt[Op.gte] = new Date(opts.from * 1000)
  if (opts.to) createdAt[Op.lte] = new Date(opts.to * 1000)
  if (Object.getOwnPropertySymbols(createdAt).length) where.createdAt = createdAt
  if (opts.q) {
    const like = `%${opts.q}%`
    where[Op.or as unknown as string] = [
      { toNumber: { [Op.like]: like } },
      { fromNumber: { [Op.like]: like } },
      { "$customer.name$": { [Op.like]: like } },
      { "$customer.phone$": { [Op.like]: like } },
      { "$customer.email$": { [Op.like]: like } },
      { "$customer.company$": { [Op.like]: like } },
      { "$agent.name$": { [Op.like]: like } },
      { queueName: { [Op.like]: like } },
      { campaignName: { [Op.like]: like } },
      { disposition: { [Op.like]: like } },
      { room: { [Op.like]: like } },
      { sipCallId: { [Op.like]: like } },
      { participantIdentity: { [Op.like]: like } },
    ]
  }
  return where
}

export async function listCalls(opts: CallFilters & {
  page?: number
  pageSize?: number
  sort?: string | null
  order?: string | null
} = {}) {
  const { Call, Customer, Agent } = await db()
  const page = Math.max(1, opts.page ?? 1)
  const pageSize = Math.min(200, Math.max(1, opts.pageSize ?? 50))
  const where = buildCallWhere(opts)
  const sortCol = SORTABLE[opts.sort ?? ""] ?? "created_at"
  const sortDir = (opts.order ?? "DESC").toUpperCase() === "ASC" ? "ASC" : "DESC"
  const sequelize = Call.sequelize!
  const { rows, count } = await Call.findAndCountAll({
    where,
    include: [
      { model: Customer, as: "customer", required: false },
      { model: Agent, as: "agent", required: false, attributes: ["uuid", "name", "email", "status"] },
    ],
    distinct: true,
    order: [[sequelize.literal(`"Call"."${sortCol}"`), sortDir]],
    limit: pageSize,
    offset: (page - 1) * pageSize,
  })
  return {
    calls: rows.map((r) => callWithRelations(r.toJSON() as unknown as Record<string, unknown>)),
    total: count,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(count / pageSize)),
  }
}

/** SQL-side aggregates over the current filter set — scales to 100k+ without loading rows. */
export async function callStats(opts: CallFilters = {}) {
  const { Call, Customer, Agent } = await db()
  const sequelize = Call.sequelize!
  const where = buildCallWhere(opts)
  const fn = sequelize.fn.bind(sequelize)
  const lit = sequelize.literal.bind(sequelize)
  const include = [
    { model: Customer, as: "customer", required: false, attributes: [] },
    { model: Agent, as: "agent", required: false, attributes: [] },
  ]
  const callStatus = lit('"Call"."status"') as unknown as string
  const callDirection = lit('"Call"."direction"') as unknown as string
  const talkDuration = lit('COALESCE("Call"."talk_duration_sec", "Call"."duration_sec")')

  const [totals, byStatus, byDirection] = await Promise.all([
    Call.findOne({
      where,
      include,
      attributes: [
        [fn("COUNT", lit('"Call"."id"')), "total"],
        [fn("SUM", lit('"Call"."cost_total"')), "costSum"],
        [fn("AVG", talkDuration), "avgDuration"],
        [fn("SUM", talkDuration), "durationSum"],
      ],
      raw: true,
    }) as unknown as Promise<{ total: number; costSum: number | null; avgDuration: number | null; durationSum: number | null }>,
    Call.findAll({
      where,
      include,
      attributes: [[lit('"Call"."status"'), "status"], [fn("COUNT", lit('"Call"."id"')), "c"]],
      group: [callStatus],
      raw: true,
    }) as unknown as Promise<Array<{ status: string; c: number }>>,
    Call.findAll({
      where,
      include,
      attributes: [[lit('"Call"."direction"'), "direction"], [fn("COUNT", lit('"Call"."id"')), "c"]],
      group: [callDirection],
      raw: true,
    }) as unknown as Promise<Array<{ direction: string; c: number }>>,
  ])

  const statusCounts: Record<string, number> = {}
  for (const r of byStatus) statusCounts[r.status] = Number(r.c) || 0
  const directionCounts: Record<string, number> = {}
  for (const r of byDirection) directionCounts[r.direction] = Number(r.c) || 0

  const live = (statusCounts.active ?? 0) + (statusCounts.ringing ?? 0)
  return {
    total: Number(totals?.total) || 0,
    costSum: Number(totals?.costSum) || 0,
    avgDurationSec: Math.round(Number(totals?.avgDuration) || 0),
    durationSumSec: Math.round(Number(totals?.durationSum) || 0),
    live,
    statusCounts,
    directionCounts,
  }
}

/** Distinct values for the calls filter dropdowns. */
export async function callFacets() {
  const { Call, Agent } = await db()
  const distinct = async (col: string) => {
    const rows = await Call.findAll({
      attributes: [col],
      where: { [col]: { [Op.ne]: null } },
      group: [col],
      order: [[col, "ASC"]],
      limit: 200,
      raw: true,
    })
    return rows.map((r) => (r as unknown as Record<string, unknown>)[col]).filter((v): v is string => Boolean(v))
  }
  // Agents come from the agents table (the source of truth for the mapping),
  // not from a denormalized call column.
  const agentRows = (await Agent.findAll({
    attributes: ["name"],
    where: { name: { [Op.ne]: null } },
    group: ["name"],
    order: [["name", "ASC"]],
    limit: 200,
    raw: true,
  })) as unknown as Array<{ name: string | null }>
  const [campaigns, queues] = await Promise.all([
    distinct("campaignName"),
    distinct("queueName"),
  ])
  const agents = agentRows.map((r) => r.name).filter((v): v is string => Boolean(v))
  return { agents, campaigns, queues }
}

/**
 * List customers straight from the customers table — rollups are maintained on
 * each call write, so this is a plain indexed read (no GROUP BY over calls).
 */
export async function listCustomers(opts: { page?: number; pageSize?: number; q?: string | null; sort?: string | null } = {}) {
  const { Customer } = await db()
  const page = Math.max(1, opts.page ?? 1)
  const pageSize = Math.min(200, Math.max(1, opts.pageSize ?? 50))

  const where: Record<string, unknown> = {}
  if (opts.q) {
    const like = `%${opts.q}%`
    where[Op.or as unknown as string] = [
      { name: { [Op.like]: like } },
      { phone: { [Op.like]: like } },
      { email: { [Op.like]: like } },
      { company: { [Op.like]: like } },
    ]
  }

  const sortCol = opts.sort === "cost" ? "cost_sum" : opts.sort === "calls" ? "call_count" : "last_call_at"
  const { rows, count } = await Customer.findAndCountAll({
    where,
    order: [[sortCol, "DESC"]],
    limit: pageSize,
    offset: (page - 1) * pageSize,
  })

  const toIso = (v: unknown) => (v ? new Date(v as string).toISOString() : null)
  const customers = rows.map((row) => {
    const r = row.toJSON() as unknown as Record<string, unknown>
    return {
      phone: (r.phone as string) ?? null,
      name: (r.name as string) ?? null,
      company: (r.company as string) ?? null,
      email: (r.email as string) ?? null,
      calls: Number(r.callCount) || 0,
      costSum: Number(r.costSum) || 0,
      durationSum: Number(r.durationSum) || 0,
      inbound: Number(r.inboundCount) || 0,
      outbound: Number(r.outboundCount) || 0,
      negative: Number(r.negativeCount) || 0,
      lastCallAt: toIso(r.lastCallAt),
      firstCallAt: toIso(r.firstCallAt),
    }
  })
  return { customers, total: count, page, pageSize, totalPages: Math.max(1, Math.ceil(count / pageSize)) }
}

/** Webhook/system events tied to a specific call (by SIP id, room+identity, or call id). */
export async function listCallEvents(call: { id: number; sipCallId?: string | null; room?: string | null; participantIdentity?: string | null }, limit = 200) {
  const { WebhookEvent } = await db()
  const requestedLimit = Math.min(1000, Math.max(1, limit))
  const queryLimit = Math.min(5000, Math.max(requestedLimit, requestedLimit * 5))
  const or: Array<Record<string, unknown>> = [{ callId: String(call.id) }]
  if (call.sipCallId) {
    or.push({ sipCallId: call.sipCallId }, { callId: call.sipCallId })
  }
  if (call.room && call.participantIdentity) {
    or.push({ room: call.room, participant: call.participantIdentity })
  }
  if (call.room) {
    or.push({ room: call.room })
  }
  const rows = await WebhookEvent.findAll({
    where: { [Op.or]: or } as Record<string, unknown>,
    order: [["ts", "ASC"], ["created_at", "ASC"]],
    limit: queryLimit,
  })
  const callId = String(call.id)
  const eventBelongsToCall = (event: Record<string, unknown>): boolean => {
    const eventRoom = str(event.room)
    const eventSipCallId = str(event.sipCallId)
    const eventCallId = str(event.callId)

    if (call.room && eventRoom && eventRoom !== call.room) return false
    if (call.sipCallId && eventSipCallId && eventSipCallId !== call.sipCallId) return false

    if (call.room && eventRoom === call.room) return true
    if (call.sipCallId && (eventSipCallId === call.sipCallId || eventCallId === call.sipCallId)) return true

    // Numeric call ids are only safe when the event has no stronger room/SIP
    // identity. SQLite ids can be reused across local dev resets, and old
    // outbound events must not leak into a later inbound call with the same id.
    return eventCallId === callId && !eventRoom && !eventSipCallId
  }

  return rows
    .map((r) => r.toJSON() as unknown as Record<string, unknown>)
    .filter(eventBelongsToCall)
    .slice(0, requestedLimit)
}

/** Calls still in progress (created/ringing/active) — used by the poll-based reconciler. */
export async function findOpenCalls() {
  const { Call } = await db()
  const rows = await Call.findAll({
    where: { status: { [Op.in]: openCallStatuses } },
    order: [["created_at", "ASC"]],
  })
  return rows.map((r) => r.toJSON())
}

/** Mark a call ended/terminal with a computed duration. */
export async function markCallEnded(id: number, status: CallStatus, reason?: string) {
  const { Call } = await db()
  const row = await Call.findByPk(id)
  if (!row) return
  const answered = row.get("answeredAt") as Date | null
  const endedAt = (row.get("endedAt") as Date | null) || new Date()
  const durationSec = answered
    ? Math.max(0, Math.round((endedAt.getTime() - new Date(answered).getTime()) / 1000))
    : isOpenStatus(row.get("status")) ? 0 : row.get("durationSec")
  const updateFields = applyLifecycleDurations({
    status,
    endedAt,
    durationSec,
    talkDurationSec: durationSec,
    disconnectReason: reason ?? row.get("disconnectReason"),
  }, row.toJSON() as unknown as JsonRecord)
  await row.update(updateFields as never)
}

export async function callsSummary(windowSeconds: number) {
  const { Call } = await db()
  const since = new Date(Date.now() - Math.max(0, windowSeconds) * 1000)
  const [active, finished, recent] = await Promise.all([
    Call.count({ where: { status: "active" } }),
    Call.count({ where: { status: "completed", createdAt: { [Op.gte]: since } } as Record<string, unknown> }),
    Call.findAll({ where: { endedAt: { [Op.ne]: null }, createdAt: { [Op.gte]: since } } as Record<string, unknown>, attributes: ["talkDurationSec", "durationSec"], raw: true }),
  ])
  const durations = (recent as Array<{ talkDurationSec: number | null; durationSec: number | null }>)
    .map((r) => r.talkDurationSec ?? r.durationSec ?? 0)
    .filter((d) => d > 0)
  const avg = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 0
  return { active, finished, avgDurationSec: avg }
}

// ---------- Agents ----------

export interface AgentRow {
  uuid: string
  email: string | null
  name: string | null
  image: string | null
  provider: string
  status: AgentAttrs["status"]
  role: AgentAttrs["role"]
  kind: AgentAttrs["kind"]
  liveKitIdentity: string
  apiKeyId: string | null
  lastLoginAt: string | null
  createdAt: string | null
  callCount: number
}

/** All agents with their resolved call count (calls.agentId === agent.uuid). */
export async function listAgents(): Promise<AgentRow[]> {
  const { Agent, Call } = await db()
  const agents = (await Agent.findAll({ order: [["created_at", "DESC"]], raw: true })) as unknown as Array<
    AgentAttrs & { createdAt: string | null }
  >
  const counts = (await Call.findAll({
    attributes: ["agentId", [Call.sequelize!.fn("COUNT", "*"), "c"]],
    where: { agentId: { [Op.ne]: null } } as Record<string, unknown>,
    group: ["agentId"],
    raw: true,
  })) as unknown as Array<{ agentId: string; c: number }>
  const countMap = new Map(counts.map((r) => [r.agentId, Number(r.c) || 0]))

  return agents.map((a) => ({
    uuid: a.uuid,
    email: a.email,
    name: a.name,
    image: a.image,
    provider: a.provider,
    status: a.status,
    role: a.role,
    kind: a.kind,
    liveKitIdentity: a.liveKitIdentity,
    apiKeyId: a.apiKeyId,
    lastLoginAt: a.lastLoginAt ? new Date(a.lastLoginAt).toISOString() : null,
    createdAt: a.createdAt ? new Date(a.createdAt).toISOString() : null,
    callCount: countMap.get(a.uuid) ?? 0,
  }))
}

/**
 * Create a programmatic service (AI) agent with a fresh API key/secret. The
 * plaintext secret is returned once and never stored — only its hash is kept.
 */
export async function createServiceAgent(input: { name: string }): Promise<{
  agent: AgentRow
  apiKey: { keyId: string; secret: string }
}> {
  const { Agent } = await db()
  const uuid = randomUUID()
  const { keyId, secret, secretHash } = generateCredentials()
  const created = await Agent.create({
    uuid,
    email: null,
    name: input.name.trim() || null,
    provider: "api",
    status: "approved",
    role: "agent",
    kind: "service",
    liveKitIdentity: `agent-${uuid}`,
    apiKeyId: keyId,
    apiSecretHash: secretHash,
  })
  const a = created.toJSON() as AgentAttrs & { createdAt: string | null }
  return {
    agent: {
      uuid: a.uuid,
      email: a.email,
      name: a.name,
      image: a.image,
      provider: a.provider,
      status: a.status,
      role: a.role,
      kind: a.kind,
      liveKitIdentity: a.liveKitIdentity,
      apiKeyId: a.apiKeyId,
      lastLoginAt: null,
      createdAt: a.createdAt ? new Date(a.createdAt).toISOString() : null,
      callCount: 0,
    },
    apiKey: { keyId, secret },
  }
}

export async function updateAgentByUuid(uuid: string, patch: Partial<Pick<AgentAttrs, "name" | "email" | "status" | "role" | "liveKitIdentity">>): Promise<AgentRow | null> {
  const { Agent, Call } = await db()
  const row = await Agent.findOne({ where: { uuid } })
  if (!row) return null

  const next: Partial<Pick<AgentAttrs, "name" | "email" | "status" | "role" | "liveKitIdentity">> = {}
  if ("name" in patch) next.name = patch.name
  if ("email" in patch) next.email = patch.email
  if ("status" in patch && patch.status) next.status = patch.status
  if ("role" in patch && patch.role) next.role = patch.role
  if ("liveKitIdentity" in patch && patch.liveKitIdentity) next.liveKitIdentity = patch.liveKitIdentity

  await row.update(next)
  const a = row.toJSON() as AgentAttrs & { createdAt: string | null }
  const callCount = await Call.count({ where: { agentId: a.uuid } })
  return {
    uuid: a.uuid,
    email: a.email,
    name: a.name,
    image: a.image,
    provider: a.provider,
    status: a.status,
    role: a.role,
    kind: a.kind,
    liveKitIdentity: a.liveKitIdentity,
    apiKeyId: a.apiKeyId,
    lastLoginAt: a.lastLoginAt ? new Date(a.lastLoginAt).toISOString() : null,
    createdAt: a.createdAt ? new Date(a.createdAt).toISOString() : null,
    callCount,
  }
}

export async function deleteAgentByUuid(uuid: string): Promise<"deleted" | "has_calls" | "not_found"> {
  const { Agent, Call } = await db()
  const row = await Agent.findOne({ where: { uuid } })
  if (!row) return "not_found"
  const callCount = await Call.count({ where: { agentId: uuid } })
  if (callCount > 0) return "has_calls"
  await row.destroy()
  return "deleted"
}

/** Look up a service agent by its public API key id (for request auth). */
export async function findAgentByApiKeyId(keyId: string): Promise<AgentAttrs | null> {
  const { Agent } = await db()
  const row = await Agent.findOne({ where: { apiKeyId: keyId } })
  return row ? (row.toJSON() as AgentAttrs) : null
}
