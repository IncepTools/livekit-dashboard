import { NextResponse } from "next/server"
import { authEnabled } from "@/auth"
import { currentAgent } from "@/lib/current-agent"
import { agentsRepo } from "@/lib/db/repo"
import { withApiLogging, logServerEvent } from "@/lib/server-logger"
import type { AgentRole, AgentStatus } from "@/lib/db/models/agent"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type Ctx = { params: Promise<{ uuid: string }> }

const statuses = new Set<AgentStatus>(["pending", "approved", "suspended", "unmapped"])
const roles = new Set<AgentRole>(["agent", "admin"])

function text(value: unknown): string | null | undefined {
  if (value === null) return null
  if (typeof value !== "string") return undefined
  return value.trim() || null
}

function status(value: unknown): AgentStatus | undefined {
  if (typeof value !== "string") return undefined
  const normalized = value.trim().toLowerCase() as AgentStatus
  return statuses.has(normalized) ? normalized : undefined
}

function role(value: unknown): AgentRole | undefined {
  if (typeof value !== "string") return undefined
  const normalized = value.trim().toLowerCase() as AgentRole
  return roles.has(normalized) ? normalized : undefined
}

async function requireAgent() {
  if (!authEnabled) return null
  const agent = await currentAgent()
  return agent ? null : NextResponse.json({ error: "Authentication required." }, { status: 401 })
}

async function handlePATCH(req: Request, ctx: Ctx) {
  const authError = await requireAgent()
  if (authError) return authError

  const { uuid } = await ctx.params
  if (!uuid.trim()) return NextResponse.json({ error: "Invalid agent id." }, { status: 400 })

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 })
  }

  const liveKitIdentity = text(body.liveKitIdentity)
  if (liveKitIdentity === null) return NextResponse.json({ error: "LiveKit identity is required." }, { status: 400 })

  try {
    const agent = await agentsRepo.updateAgentByUuid(uuid, {
      name: text(body.name),
      email: text(body.email),
      status: status(body.status),
      role: role(body.role),
      liveKitIdentity,
      agentConfig: body.agentConfig,
    })
    if (!agent) return NextResponse.json({ error: "Agent not found." }, { status: 404 })
    await logServerEvent({
      source: "system",
      level: "info",
      event: "agent.updated",
      message: `Agent "${agent.name ?? agent.uuid}" updated`,
      raw: { uuid: agent.uuid, status: agent.status, role: agent.role, liveKitIdentity: agent.liveKitIdentity },
    })
    return NextResponse.json({ ok: true, agent })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update agent."
    return NextResponse.json({ error: message }, { status: 400 })
  }
}

async function handleDELETE(_req: Request, ctx: Ctx) {
  const authError = await requireAgent()
  if (authError) return authError

  const { uuid } = await ctx.params
  if (!uuid.trim()) return NextResponse.json({ error: "Invalid agent id." }, { status: 400 })

  const result = await agentsRepo.deleteAgentByUuid(uuid)
  if (result === "not_found") return NextResponse.json({ error: "Agent not found." }, { status: 404 })
  if (result === "has_calls") {
    return NextResponse.json({ error: "Agent has mapped calls. Suspend it instead to preserve call history." }, { status: 409 })
  }
  await logServerEvent({
    source: "system",
    level: "warn",
    event: "agent.deleted",
    message: `Agent ${uuid} deleted`,
    raw: { uuid },
  })
  return NextResponse.json({ ok: true })
}

export const PATCH = withApiLogging("api.agents.update", handlePATCH)
export const DELETE = withApiLogging("api.agents.delete", handleDELETE)
