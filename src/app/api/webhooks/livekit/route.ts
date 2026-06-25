import { NextResponse } from "next/server"
import { getWebhookReceiver, isLiveKitConfigured } from "@/lib/livekit-server"
import { handleLiveKitWebhook } from "@/lib/livekit/handlers"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * LiveKit webhook receiver. Configure your LiveKit project to POST events here
 * (Content-Type: application/webhook+json). The JWT in the Authorization header
 * is validated against your API key/secret.
 *
 * All event parsing + call-lifecycle logic lives in lib/livekit/: the event is
 * parsed into a LiveKitWebhookContext and dispatched to the SIP-leg or agent-leg
 * handler. This route only validates the request and shapes the HTTP response.
 */
async function handlePOST(req: Request) {
  if (!isLiveKitConfigured()) {
    return NextResponse.json({ error: "LiveKit is not configured." }, { status: 400 })
  }
  let ev: Awaited<ReturnType<ReturnType<typeof getWebhookReceiver>["receive"]>>
  try {
    const auth = req.headers.get("authorization") ?? ""
    const body = await req.text()
    ev = await getWebhookReceiver().receive(body, auth)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid webhook" },
      { status: 401 },
    )
  }

  try {
    await handleLiveKitWebhook(ev)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to store webhook" },
      { status: 500 },
    )
  }
}

export async function GET() {
  return NextResponse.json({
    info: "POST LiveKit webhook events here. Set Content-Type: application/webhook+json.",
  })
}

export const POST = withApiLogging("api.webhooks.livekit", handlePOST)
