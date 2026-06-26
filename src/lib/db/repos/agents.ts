/**
 * Agent repository — list/create/update/delete agents and resolve a service
 * agent by API key id for request auth. Calls store agent.uuid (resolved via
 * lib/agent-registry), and call counts join back on calls.agentId.
 *
 * Exposed as the `agentsRepo` singleton.
 */

import { randomUUID } from "node:crypto"
import { Op } from "sequelize"
import { db } from "@/lib/db"
import { generateCredentials } from "@/lib/agent-credentials"
import { agentConfigFromMetadata, mergeAgentConfig, type AgentRuntimeConfig } from "@/lib/agent-config"
import type { AgentAttrs } from "@/lib/db/models/agent"

export interface AgentRow {
  uuid: string
  email: string | null
  name: string | null
  image: string | null
  provider: string
  status: AgentAttrs["status"]
  role: AgentAttrs["role"]
  kind: AgentAttrs["kind"]
  liveKitIdentity: string
  apiKeyId: string | null
  agentConfig: AgentRuntimeConfig
  lastLoginAt: string | null
  createdAt: string | null
  callCount: number
}

function agentRowFrom(a: AgentAttrs & { createdAt: string | null }, callCount: number): AgentRow {
  return {
    uuid: a.uuid,
    email: a.email,
    name: a.name,
    image: a.image,
    provider: a.provider,
    status: a.status,
    role: a.role,
    kind: a.kind,
    liveKitIdentity: a.liveKitIdentity,
    apiKeyId: a.apiKeyId,
    agentConfig: agentConfigFromMetadata(a.metadata),
    lastLoginAt: a.lastLoginAt ? new Date(a.lastLoginAt).toISOString() : null,
    createdAt: a.createdAt ? new Date(a.createdAt).toISOString() : null,
    callCount,
  }
}

class AgentsRepository {
  /** All agents with their resolved call count (calls.agentId === agent.uuid). */
  async listAgents(): Promise<AgentRow[]> {
    const { Agent, Call } = await db()
    const agents = (await Agent.findAll({ order: [["created_at", "DESC"]], raw: true })) as unknown as Array<
      AgentAttrs & { createdAt: string | null }
    >
    const counts = (await Call.findAll({
      attributes: ["agentId", [Call.sequelize!.fn("COUNT", "*"), "c"]],
      where: { agentId: { [Op.ne]: null } } as Record<string, unknown>,
      group: ["agentId"],
      raw: true,
    })) as unknown as Array<{ agentId: string; c: number }>
    const countMap = new Map(counts.map((r) => [r.agentId, Number(r.c) || 0]))

    return agents.map((a) => agentRowFrom(a, countMap.get(a.uuid) ?? 0))
  }

  /**
   * Create a programmatic service (AI) agent with a fresh API key/secret. The
   * plaintext secret is returned once and never stored — only its hash is kept.
   */
  async createServiceAgent(input: { name: string }): Promise<{
    agent: AgentRow
    apiKey: { keyId: string; secret: string }
  }> {
    const { Agent } = await db()
    const uuid = randomUUID()
    const { keyId, secret, secretHash } = generateCredentials()
    const created = await Agent.create({
      uuid,
      email: null,
      name: input.name.trim() || null,
      provider: "api",
      status: "approved",
      role: "agent",
      kind: "service",
      liveKitIdentity: `agent-${uuid}`,
      apiKeyId: keyId,
      apiSecretHash: secretHash,
      metadata: {
        agentConfig: {
          agentName: input.name.trim() || null,
          gender: "female",
          personality: "friendly customer support assistant",
          tone: "warm and professional",
          verbosity: "concise and direct",
          defaultCallPurpose: null,
          systemContext: null,
          script: null,
          inboundInstructions: null,
          outboundInstructions: null,
          languageInstructions: null,
          conversationRules: null,
          callFlow: null,
          knowledgeBase: null,
          toolInstructions: null,
          unknownResponse: null,
          supportInfo: null,
          safetyRules: null,
          maxResponseSentences: 2,
          webhookUrl: null,
          sttProvider: "sarvam",
          ttsProvider: "sarvam",
          sttLanguage: "hi-IN",
          ttsLanguage: "hi-IN",
          sttModel: "saarika:v2.5",
          ttsModel: "bulbul:v3",
          ttsSpeaker: "simran",
          enableNoiseSuppression: true,
        },
      },
    })
    const a = created.toJSON() as AgentAttrs & { createdAt: string | null }
    return {
      agent: agentRowFrom(a, 0),
      apiKey: { keyId, secret },
    }
  }

  async updateAgentByUuid(uuid: string, patch: Partial<Pick<AgentAttrs, "name" | "email" | "status" | "role" | "liveKitIdentity">> & { agentConfig?: unknown }): Promise<AgentRow | null> {
    const { Agent, Call } = await db()
    const row = await Agent.findOne({ where: { uuid } })
    if (!row) return null

    const next: Partial<Pick<AgentAttrs, "name" | "email" | "status" | "role" | "liveKitIdentity" | "metadata">> = {}
    if ("name" in patch) next.name = patch.name
    if ("email" in patch) next.email = patch.email
    if ("status" in patch && patch.status) next.status = patch.status
    if ("role" in patch && patch.role) next.role = patch.role
    if ("liveKitIdentity" in patch && patch.liveKitIdentity) next.liveKitIdentity = patch.liveKitIdentity
    if ("agentConfig" in patch) next.metadata = mergeAgentConfig(row.get("metadata"), patch.agentConfig)

    await row.update(next as never)
    const a = row.toJSON() as AgentAttrs & { createdAt: string | null }
    const callCount = await Call.count({ where: { agentId: a.uuid } })
    return agentRowFrom(a, callCount)
  }

  async deleteAgentByUuid(uuid: string): Promise<"deleted" | "has_calls" | "not_found"> {
    const { Agent, Call } = await db()
    const row = await Agent.findOne({ where: { uuid } })
    if (!row) return "not_found"
    const callCount = await Call.count({ where: { agentId: uuid } })
    if (callCount > 0) return "has_calls"
    await row.destroy()
    return "deleted"
  }

  /** Look up a service agent by its public API key id (for request auth). */
  async findAgentByApiKeyId(keyId: string): Promise<AgentAttrs | null> {
    const { Agent } = await db()
    const row = await Agent.findOne({ where: { apiKeyId: keyId } })
    return row ? (row.toJSON() as AgentAttrs) : null
  }

  async updateServiceAgentConfigByApiKeyId(keyId: string, patch: unknown): Promise<AgentRow | null> {
    const { Agent, Call } = await db()
    const row = await Agent.findOne({ where: { apiKeyId: keyId, kind: "service" } })
    if (!row) return null
    await row.update({ metadata: mergeAgentConfig(row.get("metadata"), patch) } as never)
    const a = row.toJSON() as AgentAttrs & { createdAt: string | null }
    const callCount = await Call.count({ where: { agentId: a.uuid } })
    return agentRowFrom(a, callCount)
  }
}

export const agentsRepo = new AgentsRepository()
