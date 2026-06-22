import { NextResponse } from "next/server"
import { ensureCollector, scrapeOnce } from "@/lib/metrics-collector"
import { prune as pruneMetrics } from "@/lib/metrics-db"
import { pruneEvents } from "@/lib/db/repo"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

function authOk(req: Request): boolean {
  const url = new URL(req.url)
  const header = req.headers.get("authorization") || ""
  const m = header.match(/^Bearer\s+(.+)$/i)
  const key = m?.[1] || url.searchParams.get("key") || ""
  const expected = process.env.CRON_SECRET || ""
  return Boolean(expected) && key === expected
}

async function handlePOST(req: Request) {
  if (!authOk(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = (await req.json().catch(() => ({}))) as { action?: string }
  const action = (body.action || "all").toLowerCase()

  const METRICS_RETENTION_MS = Number(process.env.METRICS_RETENTION_MS) || 24 * 60 * 60 * 1000
  const LOGS_RETENTION_SECONDS = Number(process.env.LOGS_RETENTION_SECONDS) || 14 * 24 * 60 * 60

  const did: string[] = []

  // Start or trigger metrics collection
  if (action === "all" || action === "metrics" || action === "start") {
    ensureCollector()
    await scrapeOnce().catch(() => {})
    did.push("metrics.scrape")
  }

  // Prune time-series + event logs for retention
  if (action === "all" || action === "prune" || action === "prune-logs") {
    try { pruneMetrics(METRICS_RETENTION_MS) } catch {}
    try { await pruneEvents(LOGS_RETENTION_SECONDS) } catch {}
    did.push("prune")
  }

  return NextResponse.json({ ok: true, did })
}

async function handleGET(req: Request) {
  if (!authOk(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  return NextResponse.json({ info: "POST with {action: 'all'|'metrics'|'start'|'prune'|'prune-logs'}" })
}

export const POST = withApiLogging("api.cron.run", handlePOST)
export const GET = withApiLogging("api.cron.info", handleGET)
