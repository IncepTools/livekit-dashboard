import type { ElementType } from "react"

export interface MetricPoint {
  t: number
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

export interface SeriesPoint {
  t: number // epoch ms
  value: number
}

export type SignalTone = "good" | "warn" | "bad" | "neutral"

export interface CompactStatProps {
  icon: ElementType
  label: string
  value: string | number
  hint: string
}

export interface SignalTileProps {
  label: string
  value: string
  detail: string
  tone: SignalTone
}

export interface SeriesChartProps {
  title?: string
  description?: string
  data: SeriesPoint[]
  label: string
  unit?: string
  color?: string
  height?: number
  emptyHint?: string
  className?: string
}
