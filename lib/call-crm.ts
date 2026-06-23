import type { CallDirection, CallStatus } from "@/lib/db/models/call"
import type { UpsertCallInput } from "@/lib/db/repo"

type JsonRecord = Record<string, unknown>

export interface NormalizedCallWebhookData {
  match: {
    sipCallId?: string | null
    room?: string | null
    participantIdentity?: string | null
  }
  patch: Partial<UpsertCallInput> & { direction?: CallDirection }
}

function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

export function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== "string") return value
  const trimmed = value.trim()
  if (!trimmed || (!trimmed.startsWith("{") && !trimmed.startsWith("["))) return value
  try {
    return JSON.parse(trimmed) as unknown
  } catch {
    return value
  }
}

function objectAt(root: JsonRecord, key: string): JsonRecord {
  const value = read(root, key)
  const parsed = parseMaybeJson(value)
  return isRecord(parsed) ? parsed : {}
}

function read(root: JsonRecord, key: string): unknown {
  if (key in root) return parseMaybeJson(root[key])
  if (!key.includes(".")) return undefined

  let cursor: unknown = root
  for (const part of key.split(".")) {
    if (!isRecord(cursor) || !(part in cursor)) return undefined
    cursor = parseMaybeJson(cursor[part])
  }
  return cursor
}

function firstValue(roots: JsonRecord[], keys: string[]): unknown {
  for (const key of keys) {
    for (const root of roots) {
      const value = read(root, key)
      if (value !== undefined && value !== null && value !== "") return value
    }
  }
  return undefined
}

function firstString(roots: JsonRecord[], keys: string[]): string | undefined {
  const value = firstValue(roots, keys)
  if (value === undefined || value === null) return undefined
  if (typeof value === "string") return value.trim() || undefined
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return undefined
}

function firstNumber(roots: JsonRecord[], keys: string[]): number | undefined {
  const value = firstValue(roots, keys)
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string") {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return undefined
}

function firstObject(roots: JsonRecord[], keys: string[]): JsonRecord | undefined {
  const value = firstValue(roots, keys)
  return isRecord(value) ? value : undefined
}

function firstArray(roots: JsonRecord[], keys: string[]): unknown[] {
  const value = firstValue(roots, keys)
  if (Array.isArray(value)) return value
  if (value === undefined || value === null || value === "") return []
  return [value]
}

function cleanObject(input: JsonRecord): JsonRecord | undefined {
  const out: JsonRecord = {}
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null || value === "") continue
    out[key] = value
  }
  return Object.keys(out).length ? out : undefined
}

function directionValue(value?: string): CallDirection | undefined {
  const normalized = value?.toLowerCase()
  if (normalized === "inbound" || normalized === "outbound") return normalized
  return undefined
}

function statusValue(value?: string): CallStatus | undefined {
  const normalized = value?.toLowerCase().replace(/[\s-]+/g, "_")
  if (
    normalized === "created" ||
    normalized === "ringing" ||
    normalized === "active" ||
    normalized === "completed" ||
    normalized === "failed" ||
    normalized === "no_answer" ||
    normalized === "busy" ||
    normalized === "canceled"
  ) return normalized
  return undefined
}

function statusFromEvent(event?: string): CallStatus | undefined {
  const e = event?.toLowerCase() ?? ""
  if (!e) return undefined
  if (e.includes("ring")) return "ringing"
  if (e.includes("answer") || e.includes("active") || e.includes("joined") || e.includes("started")) return "active"
  if (e.includes("no_answer") || e.includes("no-answer") || e.includes("timeout")) return "no_answer"
  if (e.includes("busy")) return "busy"
  if (e.includes("cancel")) return "canceled"
  if (e.includes("fail") || e.includes("error")) return "failed"
  if (e.includes("complete") || e.includes("ended") || e.includes("finished") || e.includes("left")) return "completed"
  return undefined
}

function dateFromValue(value: unknown): Date | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value
  if (typeof value === "number" && Number.isFinite(value)) {
    const ms = value > 10_000_000_000 ? value : value * 1000
    const d = new Date(ms)
    return Number.isNaN(d.getTime()) ? undefined : d
  }
  if (typeof value === "string" && value.trim()) {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? undefined : d
  }
  return undefined
}

function normalizeCostBlock(roots: JsonRecord[], prefix: "stt" | "tts" | "llm"): JsonRecord | undefined {
  const base = firstObject(roots, [`costs.${prefix}`, `cost.${prefix}`, `billing.${prefix}`, `${prefix}.costs`, `${prefix}`]) ?? {}
  const block = cleanObject({
    ...base,
    amount: firstNumber(roots, [`${prefix}Cost`, `${prefix}_cost`, `costs.${prefix}.amount`, `cost.${prefix}.amount`, `${prefix}.cost`]) ?? base.amount,
    durationMs: firstNumber(roots, [`${prefix}Ms`, `${prefix}_ms`, `${prefix}DurationMs`, `latency.${prefix}Ms`, `costs.${prefix}.durationMs`]) ?? base.durationMs,
    seconds: firstNumber(roots, [`${prefix}Seconds`, `${prefix}_seconds`, `costs.${prefix}.seconds`]) ?? base.seconds,
    vendor: firstString(roots, [`${prefix}Vendor`, `${prefix}_vendor`, `vendors.${prefix}`, `vendor.${prefix}`, `costs.${prefix}.vendor`]) ?? (typeof base.vendor === "string" ? base.vendor : undefined),
    model: firstString(roots, [`${prefix}Model`, `${prefix}_model`, `models.${prefix}`, `costs.${prefix}.model`]) ?? (typeof base.model === "string" ? base.model : undefined),
    tokens: firstNumber(roots, [`${prefix}Tokens`, `${prefix}_tokens`, `costs.${prefix}.tokens`]) ?? base.tokens,
  })
  return block
}

function normalizeCosts(roots: JsonRecord[]): JsonRecord | undefined {
  const base = firstObject(roots, ["costs", "cost", "billing"]) ?? {}
  const costs = cleanObject({
    ...base,
    currency: firstString(roots, ["currency", "costCurrency", "costs.currency", "billing.currency"]) ?? base.currency,
    total: firstNumber(roots, ["totalCost", "costTotal", "costs.total", "cost.total", "billing.total"]) ?? base.total,
    stt: normalizeCostBlock(roots, "stt") ?? base.stt,
    tts: normalizeCostBlock(roots, "tts") ?? base.tts,
    llm: normalizeCostBlock(roots, "llm") ?? base.llm,
  })
  return costs
}

function normalizeLatency(roots: JsonRecord[]): JsonRecord | undefined {
  const base = firstObject(roots, ["latency", "latencies", "timing", "timings"]) ?? {}
  return cleanObject({
    ...base,
    sttMs: firstNumber(roots, ["sttMs", "sttLatencyMs", "latency.sttMs", "timing.sttMs"]) ?? base.sttMs,
    llmMs: firstNumber(roots, ["llmMs", "llmLatencyMs", "latency.llmMs", "timing.llmMs"]) ?? base.llmMs,
    ttsMs: firstNumber(roots, ["ttsMs", "ttsLatencyMs", "latency.ttsMs", "timing.ttsMs"]) ?? base.ttsMs,
    firstTokenMs: firstNumber(roots, ["firstTokenMs", "latency.firstTokenMs", "timing.firstTokenMs"]) ?? base.firstTokenMs,
    totalMs: firstNumber(roots, ["totalMs", "durationMs", "latency.totalMs", "timing.totalMs"]) ?? base.totalMs,
  })
}

function normalizeVendor(roots: JsonRecord[]): JsonRecord | undefined {
  const base = firstObject(roots, ["vendor", "vendors", "provider", "providers"]) ?? {}
  return cleanObject({
    ...base,
    name: firstString(roots, ["vendorName", "vendor.name", "providerName", "provider.name"]) ?? base.name,
    telephony: firstString(roots, ["telephonyVendor", "sipVendor", "vendor.telephony", "providers.telephony"]) ?? base.telephony,
    stt: firstString(roots, ["sttVendor", "vendor.stt", "providers.stt"]) ?? base.stt,
    tts: firstString(roots, ["ttsVendor", "vendor.tts", "providers.tts"]) ?? base.tts,
    llm: firstString(roots, ["llmVendor", "vendor.llm", "providers.llm"]) ?? base.llm,
  })
}

function normalizeQuality(roots: JsonRecord[]): JsonRecord | undefined {
  const base = firstObject(roots, ["quality", "qa", "scorecard", "evaluation"]) ?? {}
  return cleanObject({
    ...base,
    score: firstNumber(roots, ["qualityScore", "qaScore", "quality.score", "qa.score"]) ?? base.score,
    csat: firstNumber(roots, ["csat", "quality.csat", "qa.csat"]) ?? base.csat,
    compliance: firstNumber(roots, ["compliance", "quality.compliance", "qa.compliance"]) ?? base.compliance,
    escalationRisk: firstString(roots, ["escalationRisk", "quality.escalationRisk", "qa.escalationRisk"]) ?? base.escalationRisk,
  })
}

function normalizeRecordings(roots: JsonRecord[]): unknown[] | undefined {
  const out: unknown[] = []
  for (const value of firstArray(roots, ["recordings", "recording", "egress", "egresses", "media"])) {
    const parsed = parseMaybeJson(value)
    if (typeof parsed === "string") {
      out.push({ url: parsed })
      continue
    }
    if (!isRecord(parsed)) continue
    const item = [parsed]
    const recording = cleanObject({
      ...parsed,
      url: firstString(item, ["url", "downloadUrl", "fileUrl", "location", "uri", "playbackUrl"]),
      kind: firstString(item, ["kind", "type", "mediaType", "track"]),
      mimeType: firstString(item, ["mimeType", "contentType", "format"]),
      durationSec: firstNumber(item, ["durationSec", "duration", "durationSeconds", "lengthSec"]),
      sizeBytes: firstNumber(item, ["sizeBytes", "size", "bytes"]),
      startedAt: firstString(item, ["startedAt", "startTime"]),
      egressId: firstString(item, ["egressId", "egressID", "id"]),
    })
    if (recording) out.push(recording)
  }
  return out.length ? out : undefined
}

// --- Cost summation (mirrors the UI; persisted to Call.costTotal for SQL SUM/sort) ---

function numberOf(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

function channelAmountOf(costs: JsonRecord, channel: "stt" | "tts" | "llm"): number | null {
  const block = costs[channel]
  if (isRecord(block)) {
    const amount = numberOf(block.amount) ?? numberOf(block.cost)
    if (amount !== null) return amount
  }
  return numberOf(costs[`${channel}Cost`]) ?? numberOf(costs[`${channel}_cost`])
}

export function currencyOf(costs: unknown): string {
  const record = isRecord(costs) ? costs : {}
  const value = record.currency ?? record.costCurrency
  return typeof value === "string" && value.trim() ? value.trim().toUpperCase() : "USD"
}

/** Best-effort total cost for a call: explicit total, else summed channels, else summed per-message channels. */
export function summarizeCallCost(costs: unknown, transcript: unknown): number | null {
  const root = isRecord(costs) ? costs : {}
  const explicit = numberOf(root.total) ?? numberOf(root.amount)
  if (explicit !== null) return explicit
  const channels = (["stt", "tts", "llm"] as const).map((c) => channelAmountOf(root, c)).filter((n): n is number => n !== null)
  if (channels.length) return channels.reduce((sum, value) => sum + value, 0)
  const messages = Array.isArray(transcript) ? transcript.filter(isRecord) : []
  let messageTotal = 0
  let seen = false
  for (const message of messages) {
    const mc = isRecord(message.costs) ? message.costs : {}
    for (const c of ["stt", "tts", "llm"] as const) {
      const amount = channelAmountOf(mc, c)
      if (amount !== null) { messageTotal += amount; seen = true }
    }
  }
  return seen ? messageTotal : null
}

function normalizeMessage(raw: unknown, fallback: JsonRecord, roots: JsonRecord[]): JsonRecord | null {
  const parsed = parseMaybeJson(raw)
  const message = typeof parsed === "string" ? { text: parsed } : parsed
  if (!isRecord(message)) return null
  const messageRoots = [message, ...roots]
  const text = firstString(messageRoots, ["text", "content", "message", "transcript", "utterance"])
  if (!text) return null
  const at = firstValue(messageRoots, ["at", "time", "timestamp", "ts", "createdAt"]) ?? fallback.ts
  const costs = normalizeCosts(messageRoots)
  const latency = normalizeLatency(messageRoots)
  const vendor = normalizeVendor(messageRoots)
  return cleanObject({
    id: firstString(messageRoots, ["id", "messageId", "sid"]) ?? fallback.id,
    at: dateFromValue(at)?.toISOString() ?? at,
    role: firstString(messageRoots, ["role", "speakerRole", "type"]) ?? fallback.role,
    speaker: firstString(messageRoots, ["speaker", "speakerName", "participant", "participantIdentity"]) ?? fallback.speaker,
    text,
    sentiment: firstString(messageRoots, ["sentiment"]),
    intent: firstString(messageRoots, ["intent"]),
    language: firstString(messageRoots, ["language", "locale"]),
    model: firstString(messageRoots, ["model", "llmModel", "models.llm"]),
    tokens: firstNumber(messageRoots, ["tokens", "totalTokens", "llmTokens"]),
    costs,
    latency,
    vendor,
  }) ?? null
}

function normalizeTranscript(roots: JsonRecord[]): unknown[] | undefined {
  const out: unknown[] = []
  for (const value of firstArray(roots, ["transcript", "conversation", "messages", "utterances"])) {
    const normalized = normalizeMessage(value, {}, roots)
    if (normalized) out.push(normalized)
  }
  const singleMessage = firstValue(roots, ["message", "utterance", "transcriptMessage"])
  const fallback = {
    id: firstString(roots, ["messageId", "transcriptId"]),
    ts: firstValue(roots, ["messageTs", "timestamp", "ts"]),
    role: firstString(roots, ["role", "speakerRole"]),
    speaker: firstString(roots, ["speaker", "speakerName"]),
  }
  const normalizedSingle = normalizeMessage(singleMessage, fallback, roots)
  if (normalizedSingle) out.push(normalizedSingle)
  return out.length ? out : undefined
}

function normalizeStringArray(roots: JsonRecord[], keys: string[]): unknown[] | undefined {
  const values = firstArray(roots, keys)
  const normalized: unknown[] = []
  for (const value of values) {
    if (typeof value === "string") {
      normalized.push(...value.split(",").map((item) => item.trim()).filter(Boolean))
    } else if (isRecord(value)) {
      normalized.push(value)
    }
  }
  return normalized.length ? normalized : undefined
}

export interface NormalizeCallWebhookOptions {
  // LiveKit transport events (participant_joined / participant_left / room_finished)
  // describe connection plumbing, NOT call outcome. Inferring a call status from
  // those names (e.g. "left" -> completed) corrupts the lifecycle. Callers that
  // receive transport events should pass false; semantic SIP-provider webhooks
  // (call.answered, call.completed, ...) keep the default true.
  inferStatusFromEvent?: boolean
}

export function normalizeCallWebhook(
  input: Record<string, unknown>,
  defaults: Partial<UpsertCallInput> = {},
  options: NormalizeCallWebhookOptions = {},
): NormalizedCallWebhookData {
  const { inferStatusFromEvent = true } = options
  const attrs = objectAt(input, "attributes")
  const crm = objectAt(input, "crm")
  const call = objectAt(input, "call")
  const payload = objectAt(input, "payload")
  const data = objectAt(input, "data")
  const customer = objectAt(input, "customer")
  const contact = objectAt(input, "contact")
  const agent = objectAt(input, "agent")
  const roots = [input, attrs, crm, call, payload, data, customer, contact, agent]

  const event = firstString(roots, ["event", "type", "name"])
  const status = statusValue(firstString(roots, ["status", "callStatus", "state"]))
    ?? (inferStatusFromEvent ? statusFromEvent(event) : undefined)
  const direction = directionValue(firstString(roots, ["direction", "callDirection"])) ?? defaults.direction
  const startedAt = dateFromValue(firstValue(roots, ["startedAt", "startTime", "callStartedAt"]))
  const answeredAt = dateFromValue(firstValue(roots, ["answeredAt", "answerTime", "callAnsweredAt"]))
  const endedAt = dateFromValue(firstValue(roots, ["endedAt", "endTime", "callEndedAt"]))
  const vendor = normalizeVendor(roots)

  const patch: Partial<UpsertCallInput> & { direction?: CallDirection } = {
    ...defaults,
    direction,
    status: status ?? defaults.status,
    room: firstString(roots, ["room", "roomName", "room.name"]) ?? defaults.room,
    participantId: firstString(roots, ["participantId", "participantSid", "participant.sid"]) ?? defaults.participantId,
    participantIdentity: firstString(roots, ["participant", "participantIdentity", "identity", "participant.identity"]) ?? defaults.participantIdentity,
    sipCallId: firstString(roots, ["sipCallId", "sipCallID", "sip.callID", "sip.callId", "callId", "providerCallId"]) ?? defaults.sipCallId,
    trunkId: firstString(roots, ["trunkId", "sipTrunkId", "sipTrunkID", "sip.trunkID", "sip.trunkId", "trunk.id"]) ?? defaults.trunkId,
    fromNumber: firstString(roots, ["fromNumber", "from", "caller", "sip.from", "sip.phoneNumber", "sipPhoneNumber"]) ?? defaults.fromNumber,
    toNumber: firstString(roots, ["toNumber", "to", "callee", "sip.to", "sip.trunkPhoneNumber", "sipTrunkPhoneNumber"]) ?? defaults.toNumber,
    region: firstString(roots, ["region", "livekitRegion"]) ?? defaults.region,
    startedAt: startedAt ?? defaults.startedAt,
    answeredAt: answeredAt ?? defaults.answeredAt,
    endedAt: endedAt ?? defaults.endedAt,
    durationSec: firstNumber(roots, ["durationSec", "durationSeconds", "callDurationSec"]) ?? defaults.durationSec,
    disconnectReason: firstString(roots, ["disconnectReason", "hangupReason", "reason"]) ?? defaults.disconnectReason,
    error: firstString(roots, ["error", "errorMessage"]) ?? defaults.error,
    customerId: firstString(roots, ["customerId", "customer.id", "contactId", "crm.customerId"]) ?? defaults.customerId,
    customerName: firstString(roots, ["customerName", "customer.name", "contactName", "contact.name", "crm.customerName"]) ?? defaults.customerName,
    customerPhone: firstString(roots, ["customerPhone", "customer.phone", "contactPhone", "contact.phone"]) ?? defaults.customerPhone,
    customerEmail: firstString(roots, ["customerEmail", "customer.email", "contactEmail", "contact.email"]) ?? defaults.customerEmail,
    customerCompany: firstString(roots, ["customerCompany", "customer.company", "contactCompany", "contact.company"]) ?? defaults.customerCompany,
    agentId: firstString(roots, ["agentId", "agent.id", "assigneeId"]) ?? defaults.agentId,
    agentName: firstString(roots, ["agentName", "agent.name", "assignee", "assigneeName"]) ?? defaults.agentName,
    queueName: firstString(roots, ["queueName", "queue", "queue.name"]) ?? defaults.queueName,
    campaignName: firstString(roots, ["campaignName", "campaign", "campaign.name"]) ?? defaults.campaignName,
    vendorName: firstString(roots, ["vendorName", "vendor.name", "providerName", "provider.name"]) ?? (typeof vendor?.name === "string" ? vendor.name : undefined) ?? defaults.vendorName,
    vendor,
    language: firstString(roots, ["language", "locale"]) ?? defaults.language,
    intent: firstString(roots, ["intent", "topic"]) ?? defaults.intent,
    disposition: firstString(roots, ["disposition", "outcome", "resolution"]) ?? defaults.disposition,
    priority: firstString(roots, ["priority", "severity"]) ?? defaults.priority,
    sentiment: firstString(roots, ["sentiment", "customerSentiment"]) ?? defaults.sentiment,
    summary: firstString(roots, ["summary", "callSummary"]) ?? defaults.summary,
    notes: firstString(roots, ["notes", "agentNotes", "note"]) ?? defaults.notes,
    tags: normalizeStringArray(roots, ["tags", "labels"]) ?? defaults.tags,
    flags: normalizeStringArray(roots, ["flags", "risks", "alerts"]) ?? defaults.flags,
    transcript: normalizeTranscript(roots) ?? defaults.transcript,
    costs: normalizeCosts(roots) ?? defaults.costs,
    latency: normalizeLatency(roots) ?? defaults.latency,
    quality: normalizeQuality(roots) ?? defaults.quality,
    recordings: normalizeRecordings(roots) ?? defaults.recordings,
    crm: cleanObject({
      ...(isRecord(defaults.crm) ? defaults.crm : {}),
      ...crm,
      customer,
      contact,
      agent,
      custom: cleanObject({
        ...(isRecord(crm.custom) ? crm.custom : {}),
        ...(firstObject(roots, ["customFields", "custom", "customAttributes", "extra"]) ?? {}),
      }),
    }) ?? defaults.crm,
    metadata: cleanObject({
      ...(isRecord(defaults.metadata) ? defaults.metadata : {}),
      event,
      rawType: firstString(roots, ["type", "name"]),
    }) ?? defaults.metadata,
  }

  const match = {
    sipCallId: patch.sipCallId ?? firstString(roots, ["sipCallId", "sipCallID", "callId", "providerCallId"]) ?? null,
    room: patch.room ?? null,
    participantIdentity: patch.participantIdentity ?? null,
  }
  return { match, patch }
}
