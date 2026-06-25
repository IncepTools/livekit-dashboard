import { NextResponse } from "next/server"
import { isLiveKitConfigured, getRoomService, getEgressClient, getSipClient, getPrometheusUrl } from "@/lib/livekit-server"
import { callsRepo, eventsRepo } from "@/lib/db/repo"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type AnyRecord = Record<string, unknown>

function text(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim()
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return null
}

function num(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string") {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return 0
}

function pct(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0
}

function normalizeTrunk(raw: unknown, type: "inbound" | "outbound") {
  const t = (raw && typeof raw === "object" ? raw : {}) as AnyRecord
  const numbers = Array.isArray(t.numbers)
    ? t.numbers
    : Array.isArray(t.phoneNumbers)
      ? t.phoneNumbers
      : t.number
        ? [t.number]
        : []
  return {
    id: text(t.sipTrunkId) ?? text(t.trunkId) ?? text(t.id) ?? "unknown",
    name: text(t.name) ?? text(t.displayName) ?? `${type} trunk`,
    type,
    address: text(t.address) ?? text(t.host) ?? null,
    numbers: numbers.map((n) => text(n)).filter(Boolean),
  }
}

function summarizeAgents(calls: AnyRecord[]) {
  const map = new Map<string, {
    name: string
    id: string | null
    calls: number
    live: number
    completed: number
    failed: number
    cost: number
    duration: number
    negative: number
    lastCallAt: string | null
  }>()

  for (const call of calls) {
    const name = text(call.agentName) ?? text(call.participantIdentity) ?? "Unassigned"
    const entry = map.get(name) ?? {
      name,
      id: text(call.agentId),
      calls: 0,
      live: 0,
      completed: 0,
      failed: 0,
      cost: 0,
      duration: 0,
      negative: 0,
      lastCallAt: null,
    }
    const status = text(call.status) ?? "created"
    entry.calls += 1
    if (status === "active" || status === "ringing") entry.live += 1
    if (status === "completed") entry.completed += 1
    if (status === "failed" || status === "no_answer" || status === "busy") entry.failed += 1
    if (text(call.sentiment) === "negative") entry.negative += 1
    entry.cost += num(call.costTotal)
    entry.duration += num(call.durationSec)
    const createdAt = text(call.createdAt)
    if (createdAt && (!entry.lastCallAt || new Date(createdAt).getTime() > new Date(entry.lastCallAt).getTime())) {
      entry.lastCallAt = createdAt
    }
    map.set(name, entry)
  }

  const rows = Array.from(map.values()).map((agent) => ({
    ...agent,
    avgDurationSec: agent.calls > 0 ? Math.round(agent.duration / agent.calls) : 0,
    answerRate: pct(agent.completed, agent.completed + agent.failed),
  })).sort((a, b) => (b.live - a.live) || (b.calls - a.calls) || b.cost - a.cost)

  return {
    total: rows.length,
    active: rows.filter((agent) => agent.live > 0).length,
    rows: rows.slice(0, 12),
  }
}

async function handleGET(_req: Request) {
  if (!isLiveKitConfigured()) {
    return NextResponse.json({ error: "LiveKit is not configured." }, { status: 400 })
  }

  try {
    const svc = getRoomService()
    const egressClient = getEgressClient()

    // Fetch all rooms
    const rooms = await svc.listRooms()

    // Calculate aggregate metrics
    let totalParticipants = 0
    let totalPublishers = 0
    let totalMaxParticipants = 0
    let activeRecordings = 0

    const roomDetails = rooms.map((r) => {
      const participants = r.numParticipants ?? 0
      const publishers = r.numPublishers ?? 0
      const maxParticipants = r.maxParticipants ?? 0
      const recording = r.activeRecording ?? false

      totalParticipants += participants
      totalPublishers += publishers
      totalMaxParticipants += maxParticipants
      if (recording) activeRecordings++

      return {
        name: r.name,
        sid: r.sid,
        participants,
        publishers,
        maxParticipants,
        recording,
        createdAt: r.creationTime ? new Date(Number(r.creationTime) * 1000).toISOString() : null,
        metadata: r.metadata ?? "",
      }
    })

    // Fetch active egress
    let egressInfo: any[] = []
    try {
      egressInfo = await egressClient.listEgress({ active: true })
    } catch {
      // Egress might not be configured
    }

    // Calculate derived metrics
    const avgParticipantsPerRoom = rooms.length > 0 ? totalParticipants / rooms.length : 0
    const capacityUtilization = totalMaxParticipants > 0 ? (totalParticipants / totalMaxParticipants) * 100 : 0

    // Logs last hour
    let logCounts = { info: 0, warn: 0, error: 0 }
    try { logCounts = await eventsRepo.eventCountsSince(3600) } catch {}

    // SIP summary
    let sip = { inbound: 0, outbound: 0, rules: 0, trunks: [] as ReturnType<typeof normalizeTrunk>[] }
    try {
      const sipc = getSipClient()
      const [inb, outb, rules] = await Promise.all([
        sipc.listSipInboundTrunk().catch(() => []),
        sipc.listSipOutboundTrunk().catch(() => []),
        sipc.listSipDispatchRule().catch(() => []),
      ])
      sip = {
        inbound: inb.length,
        outbound: outb.length,
        rules: rules.length,
        trunks: [
          ...inb.map((trunk) => normalizeTrunk(trunk, "inbound")),
          ...outb.map((trunk) => normalizeTrunk(trunk, "outbound")),
        ],
      }
    } catch {}

    const nowSec = Math.floor(Date.now() / 1000)
    const since1h = nowSec - 3600
    const since24h = nowSec - 86400
    let callRollups = {
      hour: { total: 0, costSum: 0, avgDurationSec: 0, durationSumSec: 0, live: 0, statusCounts: {}, directionCounts: {} },
      day: { total: 0, costSum: 0, avgDurationSec: 0, durationSumSec: 0, live: 0, statusCounts: {}, directionCounts: {} },
      recent: [] as AnyRecord[],
      facets: { agents: [] as string[], campaigns: [] as string[], queues: [] as string[] },
    }
    try {
      const [hour, day, recent, facets] = await Promise.all([
        callsRepo.callStats({ from: since1h }),
        callsRepo.callStats({ from: since24h }),
        callsRepo.listCalls({ page: 1, pageSize: 200, from: since24h, sort: "createdAt", order: "DESC" }),
        callsRepo.callFacets(),
      ])
      callRollups = {
        hour,
        day,
        recent: recent.calls as unknown as AnyRecord[],
        facets,
      }
    } catch {}

    const dayStatus = callRollups.day.statusCounts as Record<string, number>
    const completed = dayStatus.completed ?? 0
    const failed = (dayStatus.failed ?? 0) + (dayStatus.no_answer ?? 0) + (dayStatus.busy ?? 0)
    const answerRate = pct(completed, completed + failed)
    const failureRate = pct(failed, callRollups.day.total)
    const agents = summarizeAgents(callRollups.recent)
    const eventTotal = logCounts.info + logCounts.warn + logCounts.error
    const health =
      logCounts.error > 0 || failureRate >= 20 || capacityUtilization >= 80
        ? "attention"
        : callRollups.day.live > 0 || rooms.length > 0
          ? "operational"
          : "ready"

    return NextResponse.json({
      rooms: {
        total: rooms.length,
        active: rooms.filter((r) => (r.numParticipants ?? 0) > 0).length,
      },
      participants: {
        total: totalParticipants,
        publishers: totalPublishers,
        avgPerRoom: Math.round(avgParticipantsPerRoom * 10) / 10,
      },
      capacity: {
        max: totalMaxParticipants,
        utilization: Math.round(capacityUtilization * 10) / 10,
      },
      recordings: {
        active: activeRecordings + egressInfo.length,
        egress: egressInfo.map((e: any) => ({
          id: e.id,
          roomName: e.roomName,
          status: e.status,
          startedAt: e.startedAt ? new Date(Number(e.startedAt) / 1000000).toISOString() : null,
        })),
      },
      logs: logCounts,
      sip,
      calls: {
        lastHour: callRollups.hour,
        lastDay: callRollups.day,
        recent: callRollups.recent.slice(0, 10).map((call) => ({
          id: call.id,
          status: call.status,
          direction: call.direction,
          customerName: call.customerName,
          customerPhone: call.customerPhone,
          fromNumber: call.fromNumber,
          toNumber: call.toNumber,
          agentName: call.agentName,
          queueName: call.queueName,
          durationSec: call.durationSec,
          costTotal: call.costTotal,
          currency: call.currency,
          sentiment: call.sentiment,
          priority: call.priority,
          createdAt: call.createdAt,
        })),
        answerRate,
        failureRate,
        facets: callRollups.facets,
      },
      agents,
      reliability: {
        health,
        eventTotal1h: eventTotal,
        errorRate: pct(logCounts.error, eventTotal),
        warningRate: pct(logCounts.warn, eventTotal),
        capacityUtilization: Math.round(capacityUtilization * 10) / 10,
      },
      roomDetails,
      // Simulated utilization when Prometheus is not configured.
      system: {
        prometheusConfigured: Boolean(getPrometheusUrl()),
        cpu: Math.min(95, Math.max(10, totalParticipants * 2 + Math.random() * 10)),
        ram: Math.min(90, Math.max(20, totalParticipants * 3 + Math.random() * 15)),
        network: Math.min(80, Math.max(5, totalParticipants * 1.5 + Math.random() * 10)),
      },
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unknown error" },
      { status: 500 },
    )
  }
}

export const GET = withApiLogging("api.monitoring.get", handleGET)
