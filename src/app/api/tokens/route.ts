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
    const body = (await req.json()) as TokenGrants

    // The token identity is the caller's own authenticated LiveKit identity —
    // it is never trusted from the request body. This covers both inbound and
    // outbound calls: whoever is signed in joins as their mapped identity.
    // Admins may still mint a token for an arbitrary identity (service / SIP
    // tokens, or joining as another participant).
    const isAdmin = agent?.role === "admin"
    const identity = agent && !isAdmin ? agent.liveKitIdentity : (body.identity ?? agent?.liveKitIdentity)
    if (!identity) {
      return NextResponse.json({ error: "identity is required." }, { status: 400 })
    }

    // Non-admin agents get a room-scoped join token only. Privileged grants
    // (room/SIP/ingress management) stay reserved for admins so a signed-in
    // agent can't escalate by sending them in the body.
    const grants: TokenGrants =
      agent && !isAdmin
        ? {
            identity,
            name: agent.name ?? identity,
            room: body.room,
            canPublish: body.canPublish ?? false,
            canSubscribe: body.canSubscribe ?? true,
            canPublishData: body.canPublishData ?? false,
            canPublishSources: body.canPublishSources,
            canUpdateOwnMetadata: body.canUpdateOwnMetadata ?? false,
            ttlSeconds: body.ttlSeconds,
          }
        : { ...body, identity, name: body.name ?? agent?.name ?? identity }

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
