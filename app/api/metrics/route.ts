import { NextResponse } from "next/server"
import { isLiveKitConfigured, getLiveKitConfig, getPrometheusUrl } from "@/lib/livekit-server"
import { ensureCollector, scrapeOnce } from "@/lib/metrics-collector"
import { latestAll, series } from "@/lib/metrics-db"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const CHART_WINDOW_MS = 60 * 60 * 1000 // last hour

function val(latest: Record<string, { value: number; ts: number }>, key: string): number | null {
  return latest[key] ? latest[key].value : null
}

export async function GET() {
  if (!isLiveKitConfigured()) {
    return NextResponse.json({ error: "LiveKit is not configured." }, { status: 400 })
  }

  // All store access is guarded: if the SQLite path isn't writable (e.g. a
  // root-owned Docker volume) the dashboard still renders with empty data
  // rather than failing the request.
  let l: Record<string, { value: number; ts: number }> = {}
  try {
    ensureCollector()
    l = latestAll()
    if (Object.keys(l).length === 0) {
      await scrapeOnce().catch(() => {})
      l = latestAll()
    }
  } catch {
    l = {}
  }

  const cfg = getLiveKitConfig()
  const prometheusConfigured = Boolean(getPrometheusUrl())

  const toSeries = (name: string) => {
    try {
      return series(name, CHART_WINDOW_MS).map((p) => ({ t: p.ts, value: p.value }))
    } catch {
      return []
    }
  }

  return NextResponse.json({
    region: cfg.region,
    updatedAt: Object.values(l).reduce((max, s) => Math.max(max, s.ts), 0) || null,
    live: {
      rooms: val(l, "live.rooms") ?? 0,
      activeRooms: val(l, "live.activeRooms") ?? 0,
      participants: val(l, "live.participants") ?? 0,
      publishers: val(l, "live.publishers") ?? 0,
      recordings: val(l, "live.recordings") ?? 0,
    },
    host: {
      prometheusConfigured,
      cpu: val(l, "host.cpu"),
      memBytes: val(l, "host.mem"),
      goroutines: val(l, "host.goroutines"),
      uptimeSeconds: val(l, "host.uptime"),
      nodes: val(l, "host.nodes"),
    },
    charts: {
      participants: toSeries("live.participants"),
      cpu: toSeries("host.cpu"),
      mem: toSeries("host.mem"),
    },
  })
}
