import { NextResponse } from "next/server"
import { isLiveKitConfigured } from "@/lib/livekit-server"
import { getAgentsSnapshot, getCallsSnapshot, getLivekitSnapshot } from "@/lib/monitoring-server"
import { withApiLogging } from "@/lib/server-logger"
import type { MonitoringData } from "@/app/(app)/monitoring/monitoring.types"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * Full monitoring payload — composes the per-slice snapshots. The /monitoring
 * sub-pages fetch the focused endpoints (/api/monitoring/{livekit,calls,agents,
 * other}) instead; this remains for backward compatibility / external callers.
 */
async function handleGET() {
  if (!isLiveKitConfigured()) {
    return NextResponse.json({ error: "LiveKit is not configured." }, { status: 400 })
  }
  try {
    const [livekit, calls, agents] = await Promise.all([
      getLivekitSnapshot(),
      getCallsSnapshot(),
      getAgentsSnapshot(),
    ])
    const payload: MonitoringData = {
      ...livekit,
      calls: { ...calls, facets: agents.facets },
      agents: agents.agents,
    }
    return NextResponse.json(payload)
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Unknown error" }, { status: 500 })
  }
}

export const GET = withApiLogging("api.monitoring", handleGET)
