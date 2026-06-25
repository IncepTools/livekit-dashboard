import { NextResponse } from "next/server"
import { agentsRepo } from "@/lib/db/repo"
import { withApiLogging, logServerEvent } from "@/lib/server-logger"
import { authEnabled } from "@/auth"
import { currentAgent } from "@/lib/current-agent"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

async function handleGET() {
  const agents = await agentsRepo.listAgents()
  return NextResponse.json({ agents })
}

async function handlePOST(req: Request) {
  if (authEnabled && !(await currentAgent())) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 })
  }
  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 })
  }
  const name = String(body.name ?? "").trim()
  if (!name) {
    return NextResponse.json({ error: "name is required." }, { status: 400 })
  }

  const { agent, apiKey } = await agentsRepo.createServiceAgent({ name })
  await logServerEvent({
    source: "system",
    level: "info",
    event: "agent.service.created",
    message: `Service agent "${name}" created`,
    raw: { uuid: agent.uuid, liveKitIdentity: agent.liveKitIdentity, apiKeyId: apiKey.keyId },
  })
  // The secret is returned exactly once here and never again.
  return NextResponse.json({ agent, apiKey }, { status: 201 })
}

export const GET = withApiLogging("api.agents.list", handleGET)
export const POST = withApiLogging("api.agents.create", handlePOST)
