/**
 * Server-side monitoring snapshots. The /monitoring sub-pages each fetch only
 * the slice they render, so these functions run just the backend calls their
 * slice needs (LiveKit room/SIP/egress APIs, calls/events DB queries) instead
 * of the monolithic all-at-once payload. Computation here mirrors the original
 * /api/monitoring handler exactly.
 */

import { getRoomService, getEgressClient, getSipClient, getPrometheusUrl } from "@/lib/livekit-server"
import { callsRepo, eventsRepo } from "@/lib/db/repo"
import type {
  AgentsSnapshot,
  CallsSnapshot,
  LivekitSnapshot,
  MonitoringData,
  OtherSnapshot,
} from "@/app/(app)/monitoring/monitoring.types"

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
    numbers: numbers.map((n) => text(n)).filter((v): v is string => Boolean(v)),
  }
}

function summarizeAgents(calls: AnyRecord[]): MonitoringData["agents"] {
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

const EMPTY_ROLLUP = { total: 0, costSum: 0, avgDurationSec: 0, durationSumSec: 0, live: 0, statusCounts: {}, directionCounts: {} }

/** Rooms aggregate, shared by the LiveKit and Other slices. */
async function fetchRoomAggregate() {
  const rooms = await getRoomService().listRooms()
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

  const avgParticipantsPerRoom = rooms.length > 0 ? totalParticipants / rooms.length : 0
  const capacityUtilization = totalMaxParticipants > 0 ? (totalParticipants / totalMaxParticipants) * 100 : 0
  return { rooms, roomDetails, totalParticipants, totalPublishers, totalMaxParticipants, activeRecordings, avgParticipantsPerRoom, capacityUtilization }
}

async function fetchActiveEgress(): Promise<AnyRecord[]> {
  try {
    return (await getEgressClient().listEgress({ active: true })) as unknown as AnyRecord[]
  } catch {
    return []
  }
}

function mapEgress(egressInfo: AnyRecord[]): MonitoringData["recordings"]["egress"] {
  return egressInfo.map((e) => ({
    id: text(e.id) ?? "",
    roomName: text(e.roomName) ?? "",
    status: text(e.status) ?? "",
    startedAt: e.startedAt ? new Date(Number(e.startedAt) / 1000000).toISOString() : null,
  }))
}

async function fetchLogs() {
  try {
    return await eventsRepo.eventCountsSince(3600)
  } catch {
    return { info: 0, warn: 0, error: 0 }
  }
}

async function fetchSip(): Promise<MonitoringData["sip"]> {
  try {
    const sipc = getSipClient()
    const [inb, outb, rules] = await Promise.all([
      sipc.listSipInboundTrunk().catch(() => []),
      sipc.listSipOutboundTrunk().catch(() => []),
      sipc.listSipDispatchRule().catch(() => []),
    ])
    return {
      inbound: inb.length,
      outbound: outb.length,
      rules: rules.length,
      trunks: [
        ...inb.map((trunk) => normalizeTrunk(trunk, "inbound")),
        ...outb.map((trunk) => normalizeTrunk(trunk, "outbound")),
      ],
    }
  } catch {
    return { inbound: 0, outbound: 0, rules: 0, trunks: [] }
  }
}

function simulatedSystem(totalParticipants: number): MonitoringData["system"] {
  return {
    prometheusConfigured: Boolean(getPrometheusUrl()),
    cpu: Math.min(95, Math.max(10, totalParticipants * 2 + Math.random() * 10)),
    ram: Math.min(90, Math.max(20, totalParticipants * 3 + Math.random() * 15)),
    network: Math.min(80, Math.max(5, totalParticipants * 1.5 + Math.random() * 10)),
  }
}

/** LiveKit infra slice: rooms, participants, capacity, recordings, SIP, logs, system, health. */
export async function getLivekitSnapshot(): Promise<LivekitSnapshot> {
  const nowSec = Math.floor(Date.now() / 1000)
  const since24h = nowSec - 86400
  const [agg, egressInfo, logs, sip, day] = await Promise.all([
    fetchRoomAggregate(),
    fetchActiveEgress(),
    fetchLogs(),
    fetchSip(),
    callsRepo.callStats({ from: since24h }).catch(() => EMPTY_ROLLUP),
  ])

  const dayStatus = day.statusCounts as Record<string, number>
  const failed = (dayStatus.failed ?? 0) + (dayStatus.no_answer ?? 0) + (dayStatus.busy ?? 0)
  const failureRate = pct(failed, day.total)
  const eventTotal = logs.info + logs.warn + logs.error
  const health: MonitoringData["reliability"]["health"] =
    logs.error > 0 || failureRate >= 20 || agg.capacityUtilization >= 80
      ? "attention"
      : day.live > 0 || agg.rooms.length > 0
        ? "operational"
        : "ready"

  return {
    rooms: { total: agg.rooms.length, active: agg.rooms.filter((r) => (r.numParticipants ?? 0) > 0).length },
    participants: { total: agg.totalParticipants, publishers: agg.totalPublishers, avgPerRoom: Math.round(agg.avgParticipantsPerRoom * 10) / 10 },
    capacity: { max: agg.totalMaxParticipants, utilization: Math.round(agg.capacityUtilization * 10) / 10 },
    recordings: { active: agg.activeRecordings + egressInfo.length, egress: mapEgress(egressInfo) },
    roomDetails: agg.roomDetails,
    logs,
    sip,
    reliability: {
      health,
      eventTotal1h: eventTotal,
      errorRate: pct(logs.error, eventTotal),
      warningRate: pct(logs.warn, eventTotal),
      capacityUtilization: Math.round(agg.capacityUtilization * 10) / 10,
    },
    system: simulatedSystem(agg.totalParticipants),
  }
}

/** Call rollups slice (no LiveKit/SIP/egress calls). */
export async function getCallsSnapshot(): Promise<CallsSnapshot> {
  const nowSec = Math.floor(Date.now() / 1000)
  const since1h = nowSec - 3600
  const since24h = nowSec - 86400
  const [hour, day, recent] = await Promise.all([
    callsRepo.callStats({ from: since1h }).catch(() => EMPTY_ROLLUP),
    callsRepo.callStats({ from: since24h }).catch(() => EMPTY_ROLLUP),
    callsRepo.listCalls({ page: 1, pageSize: 10, from: since24h, sort: "createdAt", order: "DESC" }).catch(() => ({ calls: [] as AnyRecord[] })),
  ])

  const dayStatus = day.statusCounts as Record<string, number>
  const completed = dayStatus.completed ?? 0
  const failed = (dayStatus.failed ?? 0) + (dayStatus.no_answer ?? 0) + (dayStatus.busy ?? 0)

  const recentCalls = (recent.calls as unknown as AnyRecord[]).map((call) => ({
    id: call.id as number,
    status: call.status as string,
    direction: call.direction as string,
    customerName: (call.customerName as string) ?? null,
    customerPhone: (call.customerPhone as string) ?? null,
    fromNumber: (call.fromNumber as string) ?? null,
    toNumber: (call.toNumber as string) ?? null,
    agentName: (call.agentName as string) ?? null,
    queueName: (call.queueName as string) ?? null,
    durationSec: (call.durationSec as number) ?? null,
    costTotal: (call.costTotal as number) ?? null,
    currency: (call.currency as string) ?? null,
    sentiment: (call.sentiment as string) ?? null,
    priority: (call.priority as string) ?? null,
    createdAt: call.createdAt as string,
  }))

  return {
    lastHour: hour,
    lastDay: day,
    recent: recentCalls,
    answerRate: pct(completed, completed + failed),
    failureRate: pct(failed, day.total),
  }
}

/** Agent leaderboard slice + facet counts. */
export async function getAgentsSnapshot(): Promise<AgentsSnapshot> {
  const nowSec = Math.floor(Date.now() / 1000)
  const since24h = nowSec - 86400
  const [recent, facets] = await Promise.all([
    callsRepo.listCalls({ page: 1, pageSize: 200, from: since24h, sort: "createdAt", order: "DESC" }).catch(() => ({ calls: [] as AnyRecord[] })),
    callsRepo.callFacets().catch(() => ({ agents: [] as string[], campaigns: [] as string[], queues: [] as string[] })),
  ])
  return {
    agents: summarizeAgents(recent.calls as unknown as AnyRecord[]),
    facets,
  }
}

/** Reliability, recordings inventory, event flow (no SIP, no call stats). */
export async function getOtherSnapshot(): Promise<OtherSnapshot> {
  const [agg, egressInfo, logs] = await Promise.all([
    fetchRoomAggregate(),
    fetchActiveEgress(),
    fetchLogs(),
  ])
  const eventTotal = logs.info + logs.warn + logs.error
  return {
    reliability: {
      health: agg.capacityUtilization >= 80 || logs.error > 0 ? "attention" : agg.rooms.length > 0 ? "operational" : "ready",
      eventTotal1h: eventTotal,
      errorRate: pct(logs.error, eventTotal),
      warningRate: pct(logs.warn, eventTotal),
      capacityUtilization: Math.round(agg.capacityUtilization * 10) / 10,
    },
    recordings: { active: agg.activeRecordings + egressInfo.length, egress: mapEgress(egressInfo) },
    logs,
    participants: { total: agg.totalParticipants, publishers: agg.totalPublishers, avgPerRoom: Math.round(agg.avgParticipantsPerRoom * 10) / 10 },
    capacity: { max: agg.totalMaxParticipants, utilization: Math.round(agg.capacityUtilization * 10) / 10 },
  }
}
