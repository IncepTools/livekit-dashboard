/**
 * Authenticates a programmatic (service) agent from its API credentials on an
 * incoming request. Used by the /api/agent/* ingestion endpoints — these are
 * machine-to-machine and bypass the session-based middleware.
 */

import { parseAgentAuthorization, secretMatchesHash } from "@/lib/agent-credentials"
import { agentsRepo } from "@/lib/db/repo"

export interface AuthenticatedAgent {
  uuid: string
  name: string | null
  liveKitIdentity: string
}

/** Returns the authenticated service agent, or null when credentials are absent/invalid. */
export async function authenticateAgentRequest(req: Request): Promise<AuthenticatedAgent | null> {
  const creds = parseAgentAuthorization(req.headers.get("authorization"))
  if (!creds) return null

  const agent = await agentsRepo.findAgentByApiKeyId(creds.keyId)
  if (!agent || agent.kind !== "service" || agent.status !== "approved") return null
  if (!secretMatchesHash(creds.secret, agent.apiSecretHash)) return null

  return { uuid: agent.uuid, name: agent.name, liveKitIdentity: agent.liveKitIdentity }
}
