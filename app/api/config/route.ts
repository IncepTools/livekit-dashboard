import { NextResponse } from "next/server"
import { getLiveKitClientSignalPath, getLiveKitConfig, isLiveKitConfigured, getRoomService } from "@/lib/livekit-server"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

async function handleGET(_req: Request) {
  const cfg = getLiveKitConfig()
  const configured = isLiveKitConfigured()
  const signalPath = configured ? await getLiveKitClientSignalPath() : cfg.clientSignalPath

  let connectionStatus = "unknown"
  let roomCount = 0
  let error: string | null = null

  if (configured) {
    try {
      const svc = getRoomService()
      const rooms = await svc.listRooms()
      roomCount = rooms.length
      connectionStatus = "connected"
    } catch (err) {
      connectionStatus = "error"
      error = err instanceof Error ? err.message : "Unknown error"
    }
  } else {
    connectionStatus = "not_configured"
  }

  return NextResponse.json({
    configured,
    url: cfg.url,
    clientUrl: cfg.clientUrl,
    clientSignalPath: signalPath,
    hasApiKey: Boolean(cfg.apiKey),
    hasApiSecret: Boolean(cfg.apiSecret),
    region: cfg.region,
    connectionStatus,
    roomCount,
    error,
  })
}

export const GET = withApiLogging("api.config.check", handleGET)
