import { NextResponse } from "next/server"
import { createAccessToken, getLiveKitClientSignalPath, getLiveKitConfig, isLiveKitConfigured, type TokenGrants } from "@/lib/livekit-server"
import { withApiLogging } from "@/lib/server-logger"
import { authEnabled } from "@/auth"
import { currentAgent } from "@/lib/current-agent"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

async function handlePOST(req: Request) {
  if (!isLiveKitConfigured()) {
    return NextResponse.json({ error: "LiveKit is not configured." }, { status: 400 })
  }
  try {
    const agent = await currentAgent()
    if (authEnabled && !agent) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 })
    }
    const grants = (await req.json()) as TokenGrants
    if (!grants?.identity) {
      return NextResponse.json({ error: "identity is required." }, { status: 400 })
    }
    if (agent && agent.role !== "admin" && grants.identity !== agent.liveKitIdentity) {
      return NextResponse.json({ error: "Agents can only mint tokens for their mapped LiveKit identity." }, { status: 403 })
    }
    const token = await createAccessToken(grants)
    const cfg = getLiveKitConfig()
    const signalPath = await getLiveKitClientSignalPath()
    return NextResponse.json({
      token,
      url: cfg.clientUrl,
      signalPath,
      identity: grants.identity,
      expiresIn: grants.ttlSeconds ?? 21600,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unknown error" },
      { status: 500 },
    )
  }
}

export const POST = withApiLogging("api.tokens.create", handlePOST)
