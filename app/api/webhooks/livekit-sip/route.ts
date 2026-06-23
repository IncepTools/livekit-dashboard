import { NextResponse } from "next/server"
import { isLiveKitConfigured } from "@/lib/livekit-server"
import { normalizeCallWebhook } from "@/lib/call-crm"
import { drainCallRoom, isTerminalCallStatus, secondsBetween } from "@/lib/call-lifecycle"
import { findCallByMatch, findLatestCallByRoom, mergeCallData, recordEvent } from "@/lib/db/repo"
import type { EventLevel } from "@/lib/db/models/webhook-event"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

function str(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim()
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return null
}

function dateValue(value: unknown): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value
  if (typeof value === "string" && value.trim()) {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

/**
 * Flexible webhook endpoint for your SIP provider's own call events
 * (Twilio/Telnyx/etc. status callbacks). Accepts JSON and stores it as
 * source = "sip". Send at least { event }, optionally
 * { level, room, participant, ts, callId }.
 */
async function handlePOST(req: Request) {
  if (!isLiveKitConfigured()) {
    return NextResponse.json({ error: "LiveKit is not configured." }, { status: 400 })
  }
  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 })
  }

  try {
    const lvl = String(body.level ?? "").toLowerCase()
    const level: EventLevel = lvl === "error" ? "error" : lvl === "warn" ? "warn" : "info"
    const normalized = normalizeCallWebhook(body)
    await recordEvent({
      id: (body.id as string) || crypto.randomUUID(),
      ts: typeof body.ts === "number" ? (body.ts as number) : Math.floor(Date.now() / 1000),
      source: "sip",
      level,
      event: String(body.event ?? "sip.event"),
      room: normalized.patch.room ?? (body.room as string) ?? null,
      participant: normalized.patch.participantIdentity ?? (body.participant as string) ?? null,
      callId: normalized.patch.sipCallId ?? (body.callId as string) ?? null,
      sipCallId: normalized.patch.sipCallId ?? (body.sipCallId as string) ?? (body.callId as string) ?? null,
      raw: body,
    })
    const existing = await findCallByMatch(normalized.match)
      ?? (normalized.match.room ? await findLatestCallByRoom(normalized.match.room, { openOnly: true }) : null)
    if (normalized.match.sipCallId || (normalized.match.room && normalized.match.participantIdentity)) {
      const endedAt = normalized.patch.endedAt ?? (isTerminalCallStatus(normalized.patch.status) ? new Date() : undefined)
      const answeredAt = dateValue(normalized.patch.answeredAt) ?? dateValue(existing?.answeredAt)
      const durationSec = normalized.patch.durationSec
        ?? (endedAt && answeredAt ? secondsBetween(answeredAt, endedAt) ?? undefined : undefined)
      const updated = await mergeCallData(normalized.match, {
        ...normalized.patch,
        endedAt,
        durationSec,
      })
      if (isTerminalCallStatus(updated.status) && updated.room) {
        await drainCallRoom({
          room: str(updated.room)!,
          callId: str(updated.id),
          sipCallId: str(updated.sipCallId),
          reason: str(updated.disconnectReason) ?? "sip_webhook_terminal",
        })
      }
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to store SIP webhook" }, { status: 500 })
  }
}

export async function GET() {
  // Live contract reference. Every field is optional except a way to match the
  // call (sipCallId, or room + participant). Unknown keys are preserved under
  // crm.custom. Costs/transcript merge additively across repeated events.
  return NextResponse.json({
    info: "POST SIP/agent call events here as JSON. Send incrementally — fields merge into the matching call.",
    matching: "Provide sipCallId (preferred) OR room + participant to identify the call.",
    example: {
      event: "call.completed",
      sipCallId: "SCL_xxx",
      room: "support-123",
      participant: "caller-1",
      direction: "inbound",
      status: "completed",
      startedAt: "2026-06-23T10:00:00Z",
      answeredAt: "2026-06-23T10:00:04Z",
      endedAt: "2026-06-23T10:03:20Z",
      durationSec: 196,
      customer: { id: "C-9", name: "Asha Rao", phone: "+9199...", email: "a@x.com", company: "Acme" },
      agent: { id: "A-2", name: "Ravi" },
      queueName: "billing",
      campaignName: "renewals-q3",
      language: "en-IN",
      intent: "billing_dispute",
      disposition: "resolved",
      priority: "high",
      sentiment: "negative",
      summary: "Customer disputed a charge; refund issued.",
      notes: "Promised callback in 24h.",
      tags: ["refund", "vip"],
      flags: ["escalation-risk"],
      vendor: { telephony: "twilio", stt: "deepgram", llm: "openai", tts: "elevenlabs" },
      costs: {
        currency: "USD",
        total: 0.0421,
        stt: { amount: 0.004, seconds: 196, vendor: "deepgram", model: "nova-2" },
        llm: { amount: 0.031, tokens: 5400, vendor: "openai", model: "gpt-4o" },
        tts: { amount: 0.0071, vendor: "elevenlabs", model: "turbo-v2" },
      },
      latency: { sttMs: 180, llmMs: 640, ttsMs: 220, firstTokenMs: 410, totalMs: 1040 },
      quality: { score: 82, csat: 4, compliance: 100, escalationRisk: "medium" },
      transcript: [
        {
          id: "m1", at: "2026-06-23T10:00:05Z", role: "customer", text: "I was double charged.",
          sentiment: "negative",
        },
        {
          id: "m2", at: "2026-06-23T10:00:09Z", role: "agent", text: "Let me check that for you.",
          model: "gpt-4o", tokens: 240,
          costs: { llm: { amount: 0.0012 }, tts: { amount: 0.0003 }, stt: { amount: 0.0001 } },
          latency: { llmMs: 600, ttsMs: 210, sttMs: 170 },
          vendor: { stt: "deepgram", llm: "openai", tts: "elevenlabs" },
        },
      ],
      recordings: [{ url: "https://.../rec.mp3", kind: "audio", durationSec: 196, mimeType: "audio/mpeg" }],
      customFields: { crmTicket: "ZD-4521", accountTier: "gold" },
    },
  })
}

export const POST = withApiLogging("api.webhooks.sip", handlePOST)
