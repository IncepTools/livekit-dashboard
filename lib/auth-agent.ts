import { randomUUID } from "node:crypto"
import type { Account, Profile, User } from "next-auth"
import type { AdapterUser } from "next-auth/adapters"
import { db } from "@/lib/db"
import type { AgentAttrs, AgentRole, AgentStatus } from "@/lib/db/models/agent"
import { extractTenant, shouldApproveAgent, tenantAllowed } from "@/lib/auth-policy"

type OAuthUser = User | AdapterUser

export interface AuthAgentSession {
  id: string
  email: string
  name: string | null
  image: string | null
  role: AgentRole
  status: AgentStatus
  tenantId: string | null
  liveKitIdentity: string
}

function clean(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null
}

function toSessionAgent(agent: AgentAttrs): AuthAgentSession {
  return {
    id: agent.uuid,
    // OAuth agents always have an email; unmapped rows never become sessions.
    email: agent.email ?? "",
    name: agent.name,
    image: agent.image,
    role: agent.role,
    status: agent.status,
    tenantId: agent.tenantId,
    liveKitIdentity: agent.liveKitIdentity,
  }
}

export async function findAgentByEmail(email: string | null | undefined): Promise<AuthAgentSession | null> {
  const normalized = clean(email)?.toLowerCase()
  if (!normalized) return null
  const { Agent } = await db()
  const agent = await Agent.findOne({ where: { email: normalized } })
  return agent ? toSessionAgent(agent.toJSON() as AgentAttrs) : null
}

export async function upsertAgentFromOAuth(input: {
  user: OAuthUser
  account: Account
  profile?: Profile
}): Promise<AuthAgentSession> {
  const email = clean(input.user.email)?.toLowerCase()
  if (!email) throw new Error("OAuth provider did not return an email address.")

  const { Agent } = await db()
  const existing = await Agent.findOne({ where: { email } })
  const tenant = extractTenant(input.account, input.profile, input.user)
  const allowed = tenantAllowed(tenant, email)
  const approved = shouldApproveAgent({ email, tenantAllowed: allowed })
  const now = new Date()

  if (existing) {
    await existing.update({
      name: clean(input.user.name) ?? existing.name,
      image: clean(input.user.image) ?? existing.image,
      provider: input.account.provider,
      providerAccountId: clean(input.account.providerAccountId) ?? existing.providerAccountId,
      tenantId: tenant.id ?? existing.tenantId,
      tenantName: tenant.name ?? existing.tenantName,
      status: existing.status === "pending" && approved ? "approved" : existing.status,
      lastLoginAt: now,
      metadata: {
        ...(typeof existing.metadata === "object" && existing.metadata ? existing.metadata as Record<string, unknown> : {}),
        lastProvider: input.account.provider,
      },
    })
    return toSessionAgent(existing.toJSON() as AgentAttrs)
  }

  const uuid = randomUUID()
  const agent = await Agent.create({
    uuid,
    email,
    name: clean(input.user.name),
    image: clean(input.user.image),
    provider: input.account.provider,
    providerAccountId: clean(input.account.providerAccountId),
    tenantId: tenant.id,
    tenantName: tenant.name,
    status: approved ? "approved" : "pending",
    role: "agent",
    liveKitIdentity: `agent-${uuid}`,
    lastLoginAt: now,
    metadata: { firstProvider: input.account.provider },
  })
  return toSessionAgent(agent.toJSON() as AgentAttrs)
}
