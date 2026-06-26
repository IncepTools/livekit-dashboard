// Real LiveKit/host metrics from the local store + Prometheus, served by
// /api/metrics. Shared by the business dashboard (ops summary) and the
// monitoring surface (full infra view).

export interface MetricPoint {
  t: number
  value: number
}

export interface SeriesPoint {
  t: number // epoch ms
  value: number
}

export interface MetricsData {
  region: string
  updatedAt: number | null
  logs: { info1h: number; warn1h: number; error1h: number }
  sip: { inbound: number; outbound: number; rules: number }
  calls: { active: number; finished: number; avgDurationSec: number; joins1h: number; leaves1h: number }
  live: {
    rooms: number
    activeRooms: number
    participants: number
    publishers: number
    recordings: number
  }
  host: {
    prometheusConfigured: boolean
    cpu: number | null
    memBytes: number | null
    goroutines: number | null
    uptimeSeconds: number | null
    nodes: number | null
    fds?: number | null
  }
  charts: {
    participants: MetricPoint[]
    cpu: MetricPoint[]
    mem: MetricPoint[]
    roomsActive: MetricPoint[]
    netRx: MetricPoint[]
    netTx: MetricPoint[]
    pktDrop: MetricPoint[]
  }
}

export const METRICS_POLLING_INTERVAL = 5000

export const LIVE_THRESHOLD_MS = 60_000

export function formatBytes(bytes: number | null): string {
  if (bytes === null) return "n/a"
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`
  return `${Math.round(bytes / 1e6)} MB`
}

export function formatUptime(seconds: number | null): string {
  if (seconds === null) return "n/a"
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

export function formatPct(value: number): string {
  return `${Math.round(value * 10) / 10}%`
}

// Compute simple trend vs the first point in the visible window.
export function pctTrend(xs?: SeriesPoint[] | null): number | undefined {
  const arr = xs ?? []
  if (!arr.length) return undefined
  const first = arr[0]?.value ?? 0
  const last = arr[arr.length - 1]?.value ?? 0
  if (first <= 0) return last > 0 ? 100 : 0
  return ((last - first) / first) * 100
}
