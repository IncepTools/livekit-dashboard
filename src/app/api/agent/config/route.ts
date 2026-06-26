import { NextResponse } from "next/server"
import { authenticateAgentRequest } from "@/lib/agent-auth"
import { agentConfigFromMetadata } from "@/lib/agent-config"
import { agentsRepo } from "@/lib/db/repo"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

async function handleGET(req: Request) {
  const agent = await authenticateAgentRequest(req)
  if (!agent) return NextResponse.json({ error: "Invalid API credentials." }, { status: 401 })

  const row = await agentsRepo.findAgentByApiKeyId(agent.apiKeyId)
  if (!row) return NextResponse.json({ error: "Agent not found." }, { status: 404 })

  return NextResponse.json({
    agent: {
      id: row.uuid,
      name: row.name,
      liveKitIdentity: row.liveKitIdentity,
      config: agentConfigFromMetadata(row.metadata),
    },
  })
}

async function notifyWebhook(url: string | null, config: unknown, req: Request) {
  if (!url) return
  try {
    await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: req.headers.get("authorization") ?? "",
        "X-Agent-Api-Key": req.headers.get("x-agent-api-key") ?? req.headers.get("x-api-key") ?? "",
        "X-Agent-Api-Secret": req.headers.get("x-agent-api-secret") ?? req.headers.get("x-api-secret") ?? "",
      },
      body: JSON.stringify({ agentConfig: config }),
    })
  } catch {
    // Runtime agents may be private/offline. The config update remains stored.
  }
}

async function handlePATCH(req: Request) {
  const agent = await authenticateAgentRequest(req)
  if (!agent) return NextResponse.json({ error: "Invalid API credentials." }, { status: 401 })

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 })
  }

  const updated = await agentsRepo.updateServiceAgentConfigByApiKeyId(agent.apiKeyId, body.agentConfig ?? body)
  if (!updated) return NextResponse.json({ error: "Agent not found." }, { status: 404 })

  await notifyWebhook(updated.agentConfig.webhookUrl, updated.agentConfig, req)
  return NextResponse.json({ ok: true, agent: updated })
}

export const GET = withApiLogging("api.agent.config.get", handleGET)
export const PATCH = withApiLogging("api.agent.config.update", handlePATCH)
