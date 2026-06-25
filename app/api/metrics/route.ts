import { NextResponse } from "next/server"
import { isLiveKitConfigured, getLiveKitConfig, getPrometheusUrl } from "@/lib/livekit-server"
import { ensureCollector, scrapeOnce } from "@/lib/metrics-collector"
import { latestAll, series } from "@/lib/metrics-db"
import { callsRepo, eventsRepo } from "@/lib/db/repo"
import { getSipClient } from "@/lib/livekit-server"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const CHART_WINDOW_MS = 60 * 60 * 1000 // last hour

function val(latest: Record<string, { value: number; ts: number }>, key: string): number | null {
  return latest[key] ? latest[key].value : null
}

async function handleGET(_req: Request) {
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

  // Logs summary (best-effort; empty when DB not writable yet)
  let logs = { info1h: 0, warn1h: 0, error1h: 0 }
  try {
    const c = await eventsRepo.eventCountsSince(3600)
    logs = { info1h: c.info, warn1h: c.warn, error1h: c.error }
  } catch {}

  // SIP summary (best-effort)
  let sip = { inbound: 0, outbound: 0, rules: 0 }
  try {
    const sipc = getSipClient()
    const [inb, outb, rules] = await Promise.all([
      sipc.listSipInboundTrunk().catch(() => []),
      sipc.listSipOutboundTrunk().catch(() => []),
      sipc.listSipDispatchRule().catch(() => []),
    ])
    sip = { inbound: inb.length, outbound: outb.length, rules: rules.length }
  } catch {}

  const toSeries = (name: string) => {
    try {
      return series(name, CHART_WINDOW_MS).map((p) => ({ t: p.ts, value: p.value }))
    } catch {
      return []
    }
  }

  // Call analytics (best-effort)
  const sinceSec = Math.floor(Date.now() / 1000) - 3600
  let calls = { active: 0, finished: 0, avgDurationSec: 0, joins1h: 0, leaves1h: 0 }
  try {
    const [summary, joins, leaves] = await Promise.all([
      callsRepo.callsSummary(3600),
      eventsRepo.listEvents({ event: "participant_joined", sinceTs: sinceSec, pageSize: 1 }),
      eventsRepo.listEvents({ event: "participant_left", sinceTs: sinceSec, pageSize: 1 }),
    ])
    calls = { ...summary, joins1h: joins.total, leaves1h: leaves.total }
  } catch {}

  return NextResponse.json({
    region: cfg.region,
    updatedAt: Object.values(l).reduce((max, s) => Math.max(max, s.ts), 0) || null,
    logs,
    sip,
    calls,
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
      fds: val(l, "host.fds"),
    },
    charts: {
      participants: toSeries("live.participants"),
      cpu: toSeries("host.cpu"),
      mem: toSeries("host.mem"),
      roomsActive: toSeries("live.activeRooms"),
      netRx: toSeries("host.net.rx_bps"),
      netTx: toSeries("host.net.tx_bps"),
      pktDrop: toSeries("host.pkt.drop_pps"),
    },
  })
}

export const GET = withApiLogging("api.metrics.get", handleGET)
