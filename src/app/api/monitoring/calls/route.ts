import { NextResponse } from "next/server"
import { getCallsSnapshot } from "@/lib/monitoring-server"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

async function handleGET() {
  try {
    return NextResponse.json(await getCallsSnapshot())
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Unknown error" }, { status: 500 })
  }
}

export const GET = withApiLogging("api.monitoring.calls", handleGET)
