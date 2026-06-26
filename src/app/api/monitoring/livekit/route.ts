import { NextResponse } from "next/server"
import { isLiveKitConfigured } from "@/lib/livekit-server"
import { getLivekitSnapshot } from "@/lib/monitoring-server"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

async function handleGET() {
  if (!isLiveKitConfigured()) {
    return NextResponse.json({ error: "LiveKit is not configured." }, { status: 400 })
  }
  try {
    return NextResponse.json(await getLivekitSnapshot())
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Unknown error" }, { status: 500 })
  }
}

export const GET = withApiLogging("api.monitoring.livekit", handleGET)
