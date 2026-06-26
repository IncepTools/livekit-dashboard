/**
 * Transcript-message + recording children of a call, plus the call-level cost
 * rollup. Messages/recordings live in their own tables; the `messagesRepo`
 * singleton persists new ones (dedup-on-write). `assembleTranscript` is a pure
 * shaping helper (used on read by the calls repo) so it stays a plain export.
 */

import { db } from "@/lib/db"
import { summarizeCallCost, currencyOf } from "@/lib/call-crm"
import { asArray, isRecord, num, rec, str, type JsonRecord } from "@/lib/db/json"

function messageRowFrom(callId: number, idx: number, msg: JsonRecord) {
  const costs = rec(msg.costs)
  const latency = rec(msg.latency)
  const vendor = rec(msg.vendor)
  const systemStats = rec(msg.systemStats)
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
    tokens: num(msg.tokens) ?? num(llm.tokens),
    inputTokens: num(msg.inputTokens) ?? num(llm.inputTokens),
    outputTokens: num(msg.outputTokens) ?? num(llm.outputTokens),
    cachedTokens: num(msg.cachedTokens) ?? num(llm.cachedTokens),
    tokenEstimated: typeof msg.tokenEstimated === "boolean" ? msg.tokenEstimated : typeof llm.estimated === "boolean" ? llm.estimated : null,
    sttSeconds: num(msg.sttSeconds) ?? num(stt.seconds),
    ttsChars: num(msg.ttsChars) ?? num(tts.chars),
    systemStats: Object.keys(systemStats).length ? systemStats : null,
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

/** Rebuild the per-message transcript objects (the shape the UI expects) from rows. */
export function assembleTranscript(rows: Array<Record<string, unknown>>): unknown[] {
  return rows.map((m) => {
    const currency = (m.currency as string) || undefined
    const channel = (cost: unknown, ms: unknown, vendor: unknown, extra?: JsonRecord) => {
      const block: JsonRecord = {}
      if (cost !== null && cost !== undefined) block.amount = cost
      if (ms !== null && ms !== undefined) block.durationMs = ms
      if (vendor) block.vendor = vendor
      if (extra) {
        for (const [key, value] of Object.entries(extra)) {
          if (value !== null && value !== undefined) block[key] = value
        }
      }
      return Object.keys(block).length ? block : undefined
    }
    const costs: JsonRecord = {}
    if (currency) costs.currency = currency
    const stt = channel(m.sttCost, m.sttMs, m.sttVendor, m.sttSeconds !== null && m.sttSeconds !== undefined ? { seconds: m.sttSeconds } : undefined)
    const llm = channel(m.llmCost, m.llmMs, m.llmVendor, {
      tokens: m.tokens,
      inputTokens: m.inputTokens,
      outputTokens: m.outputTokens,
      cachedTokens: m.cachedTokens,
      estimated: m.tokenEstimated,
    })
    const tts = channel(m.ttsCost, m.ttsMs, m.ttsVendor, m.ttsChars !== null && m.ttsChars !== undefined ? { chars: m.ttsChars } : undefined)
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
      inputTokens: m.inputTokens,
      outputTokens: m.outputTokens,
      cachedTokens: m.cachedTokens,
      tokenEstimated: m.tokenEstimated,
      sttSeconds: m.sttSeconds,
      ttsChars: m.ttsChars,
      systemStats: m.systemStats,
      costs: Object.keys(costs).length ? costs : undefined,
      latency: { sttMs: m.sttMs, llmMs: m.llmMs, ttsMs: m.ttsMs },
      vendor: { stt: m.sttVendor, llm: m.llmVendor, tts: m.ttsVendor },
    }
  })
}

class MessagesRepository {
  async persistMessages(callId: number, transcript: unknown): Promise<number> {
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

  async persistRecordings(callId: number, recordings: unknown): Promise<number> {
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

  /** Recompute a call's denormalized cost_total from its message rows + call-level JSON. */
  async recomputeCallCostTotal(callId: number, callJson: JsonRecord): Promise<{ costTotal: number | null; currency: string | null }> {
    const { CallMessage } = await db()
    const msgs = (await CallMessage.findAll({ where: { callId }, attributes: ["sttCost", "llmCost", "ttsCost", "currency"], raw: true })) as unknown as Array<Record<string, unknown>>
    const messageSum = msgs.reduce((s, m) => s + (Number(m.sttCost) || 0) + (Number(m.llmCost) || 0) + (Number(m.ttsCost) || 0), 0)
    const callLevel = summarizeCallCost(callJson.costs, [])
    const total = callLevel ?? (messageSum > 0 ? messageSum : null)
    const currency = currencyOf(callJson.costs) || (msgs.find((m) => m.currency)?.currency as string) || null
    return { costTotal: total, currency }
  }
}

export const messagesRepo = new MessagesRepository()
