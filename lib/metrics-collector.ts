/**
 * Periodic collector: scrapes the LiveKit Prometheus /metrics endpoint and the
 * server SDK, then writes a unified snapshot to the local SQLite store. Acts as
 * a tiny self-contained replacement for a Prometheus server.
 */

import {
  getPrometheusUrl,
  getRoomService,
  getEgressClient,
  isLiveKitConfigured,
} from "@/lib/livekit-server"
import { parsePrometheus, firstByName, sumByName, distinctLabelValues } from "@/lib/prometheus"
import { insertSnapshot, prune, type Snapshot } from "@/lib/metrics-db"

const SCRAPE_INTERVAL_MS = Number(process.env.METRICS_SCRAPE_INTERVAL_MS) || 15_000
const RETENTION_MS = Number(process.env.METRICS_RETENTION_MS) || 24 * 60 * 60 * 1000

// process_cpu_seconds_total is a counter → CPU% is its rate between scrapes.
let cpuSample: { seconds: number; atMs: number } | null = null
let netSample: { rx: number; tx: number; atMs: number } | null = null
let pktSample: { out: number; drop: number; atMs: number } | null = null

async function collectHost(snapshot: Snapshot): Promise<void> {
  const url = getPrometheusUrl()
  if (!url) return
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)
  let text: string
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" })
    if (!res.ok) return
    text = await res.text()
  } finally {
    clearTimeout(timer)
  }

  const samples = parsePrometheus(text)
  const mem = firstByName(samples, "process_resident_memory_bytes")
  const start = firstByName(samples, "process_start_time_seconds")
  const cpuTotal = sumByName(samples, "process_cpu_seconds_total")
  const goroutines = firstByName(samples, "go_goroutines")
  const nodes = distinctLabelValues(samples, "node_id", "nodeID", "node")
  const fds = firstByName(samples, "process_open_fds")

  const rxTotal = firstByName(samples, "process_network_receive_bytes_total")
  const txTotal = firstByName(samples, "process_network_transmit_bytes_total")
  const pktOut = (() => {
    const xs = samples.filter((s) => s.name === "livekit_node_packet_total" && s.labels?.type === "out")
    if (!xs.length) return null
    return xs.reduce((acc, s) => acc + s.value, 0)
  })()
  const pktDrop = (() => {
    const xs = samples.filter((s) => s.name === "livekit_node_packet_total" && s.labels?.type === "dropped")
    if (!xs.length) return null
    return xs.reduce((acc, s) => acc + s.value, 0)
  })()

  if (mem !== null) snapshot["host.mem"] = mem
  if (goroutines !== null) snapshot["host.goroutines"] = goroutines
  if (nodes > 0) snapshot["host.nodes"] = nodes
  if (fds !== null) snapshot["host.fds"] = fds
  if (start !== null) snapshot["host.uptime"] = Math.max(0, Math.floor(Date.now() / 1000 - start))

  if (cpuTotal !== null) {
    const nowMs = Date.now()
    if (cpuSample) {
      const dt = (nowMs - cpuSample.atMs) / 1000
      if (dt > 0) snapshot["host.cpu"] = Math.max(0, ((cpuTotal - cpuSample.seconds) / dt) * 100)
    }
    cpuSample = { seconds: cpuTotal, atMs: nowMs }
  }

  // Network throughput (bytes/sec)
  if (rxTotal !== null || txTotal !== null) {
    const nowMs = Date.now()
    if (netSample && (rxTotal !== null || txTotal !== null)) {
      const dt = (nowMs - netSample.atMs) / 1000
      if (dt > 0) {
        if (rxTotal !== null) snapshot["host.net.rx_bps"] = Math.max(0, (rxTotal - netSample.rx) / dt)
        if (txTotal !== null) snapshot["host.net.tx_bps"] = Math.max(0, (txTotal - netSample.tx) / dt)
      }
    }
    netSample = { rx: rxTotal ?? netSample?.rx ?? 0, tx: txTotal ?? netSample?.tx ?? 0, atMs: nowMs }
  }

  // Packet rates (packets/sec)
  if (pktOut !== null || pktDrop !== null) {
    const nowMs = Date.now()
    if (pktSample && (pktOut !== null || pktDrop !== null)) {
      const dt = (nowMs - pktSample.atMs) / 1000
      if (dt > 0) {
        if (pktOut !== null) snapshot["host.pkt.out_pps"] = Math.max(0, (pktOut - pktSample.out) / dt)
        if (pktDrop !== null) snapshot["host.pkt.drop_pps"] = Math.max(0, (pktDrop - pktSample.drop) / dt)
      }
    }
    pktSample = { out: pktOut ?? pktSample?.out ?? 0, drop: pktDrop ?? pktSample?.drop ?? 0, atMs: nowMs }
  }
}

async function collectLive(snapshot: Snapshot): Promise<void> {
  if (!isLiveKitConfigured()) return
  const rooms = await getRoomService().listRooms()
  let participants = 0
  let publishers = 0
  let activeRooms = 0
  let recordings = 0
  for (const r of rooms) {
    const p = r.numParticipants ?? 0
    participants += p
    publishers += r.numPublishers ?? 0
    if (p > 0) activeRooms += 1
    if (r.activeRecording) recordings += 1
  }
  try {
    recordings += (await getEgressClient().listEgress({ active: true })).length
  } catch {
    // egress optional
  }
  snapshot["live.rooms"] = rooms.length
  snapshot["live.activeRooms"] = activeRooms
  snapshot["live.participants"] = participants
  snapshot["live.publishers"] = publishers
  snapshot["live.recordings"] = recordings
}

export async function scrapeOnce(): Promise<void> {
  const snapshot: Snapshot = {}
  // Collect metrics + reconcile call state (webhook-free) independently so one
  // failure never blocks the others.
  const { reconcileCalls } = await import("@/lib/call-sync")
  await Promise.allSettled([collectHost(snapshot), collectLive(snapshot), reconcileCalls()])
  if (Object.keys(snapshot).length > 0) {
    insertSnapshot(Date.now(), snapshot)
    prune(RETENTION_MS)
  }
}

/**
 * Start the background scrape loop once per server process. Guarded on
 * globalThis so Next.js module re-evaluation doesn't spawn duplicate timers.
 */
export function ensureCollector(): void {
  const g = globalThis as unknown as { __lkMetricsStarted?: boolean }
  if (g.__lkMetricsStarted) return
  g.__lkMetricsStarted = true
  // Kick off immediately, then on an interval. Errors are swallowed per-tick.
  void scrapeOnce().catch(() => {})
  const t = setInterval(() => void scrapeOnce().catch(() => {}), SCRAPE_INTERVAL_MS)
  // Don't keep the event loop alive solely for the timer.
  if (typeof t.unref === "function") t.unref()
}
