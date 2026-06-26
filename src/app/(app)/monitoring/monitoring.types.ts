export interface CallRollup {
  total: number
  costSum: number
  avgDurationSec: number
  durationSumSec: number
  live: number
  statusCounts: Record<string, number>
  directionCounts: Record<string, number>
}

export interface RecentCall {
  id: number
  status: string
  direction: string
  customerName: string | null
  customerPhone: string | null
  fromNumber: string | null
  toNumber: string | null
  agentName: string | null
  queueName: string | null
  durationSec: number | null
  costTotal: number | null
  currency: string | null
  sentiment: string | null
  priority: string | null
  createdAt: string
}

export interface AgentRow {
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
  avgDurationSec: number
  answerRate: number
}

export interface MonitoringData {
  rooms: { total: number; active: number }
  participants: { total: number; publishers: number; avgPerRoom: number }
  capacity: { max: number; utilization: number }
  recordings: { active: number; egress: Array<{ id: string; roomName: string; status: string; startedAt: string | null }> }
  roomDetails: Array<{ name: string; sid: string; participants: number; publishers: number; maxParticipants: number; recording: boolean; createdAt: string | null; metadata: string }>
  logs: { info: number; warn: number; error: number }
  sip: {
    inbound: number
    outbound: number
    rules: number
    trunks: Array<{ id: string; name: string; type: "inbound" | "outbound"; address: string | null; numbers: string[] }>
  }
  calls: {
    lastHour: CallRollup
    lastDay: CallRollup
    recent: RecentCall[]
    answerRate: number
    failureRate: number
    facets: { agents: string[]; campaigns: string[]; queues: string[] }
  }
  agents: { total: number; active: number; rows: AgentRow[] }
  reliability: { health: "ready" | "operational" | "attention"; eventTotal1h: number; errorRate: number; warningRate: number; capacityUtilization: number }
  system: { prometheusConfigured: boolean; cpu: number; ram: number; network: number }
}

/** Per-sub-page response slices — each monitoring tab fetches only what it renders. */
export type LivekitSnapshot = Pick<
  MonitoringData,
  "rooms" | "participants" | "capacity" | "recordings" | "roomDetails" | "logs" | "sip" | "reliability" | "system"
>
export type CallsSnapshot = Omit<MonitoringData["calls"], "facets">
export type AgentsSnapshot = { agents: MonitoringData["agents"]; facets: MonitoringData["calls"]["facets"] }
export type OtherSnapshot = Pick<MonitoringData, "reliability" | "recordings" | "logs" | "participants" | "capacity">

export type SignalTone = "good" | "warn" | "bad" | "neutral"
