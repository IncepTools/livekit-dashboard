import { NextResponse } from "next/server"
import { callsRepo, type CallFilters } from "@/lib/db/repo"
import { withApiLogging } from "@/lib/server-logger"
import { authEnabled } from "@/auth"
import { currentAgent } from "@/lib/current-agent"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const HOUR = 3600
const DAY = 86_400

async function handleGET(req: Request) {
  if (authEnabled && !(await currentAgent())) {
    return NextResponse.json({ error: "Authentication required.", points: [] }, { status: 401 })
  }
  const sp = new URL(req.url).searchParams
  const epoch = (k: string): number | null => {
    const v = sp.get(k)
    if (!v) return null
    const n = Number(v)
    if (Number.isFinite(n) && n > 0) return n > 1e12 ? Math.floor(n / 1000) : n
    const d = Date.parse(v)
    return Number.isNaN(d) ? null : Math.floor(d / 1000)
  }
  const filters: CallFilters = {
    direction: sp.get("direction"),
    status: sp.get("status"),
    priority: sp.get("priority"),
    sentiment: sp.get("sentiment"),
    agent: sp.get("agent"),
    campaign: sp.get("campaign"),
    queue: sp.get("queue"),
    from: epoch("from"),
    to: epoch("to"),
    q: sp.get("q"),
  }

  // Bucket width: explicit ?bucket=hour|day, else inferred from the window.
  const bucketParam = sp.get("bucket")
  let bucketSec = bucketParam === "hour" ? HOUR : bucketParam === "day" ? DAY : 0
  if (!bucketSec) {
    const span = filters.from && filters.to ? filters.to - filters.from : null
    bucketSec = span !== null && span <= 2 * DAY ? HOUR : DAY
  }

  try {
    const series = await callsRepo.callVolumeSeries(filters, bucketSec)
    return NextResponse.json(series)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load analytics", points: [] },
      { status: 500 },
    )
  }
}

export const GET = withApiLogging("api.calls.analytics", handleGET)
