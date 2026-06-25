import { auth, authEnabled } from "@/auth"
import type { AuthAgentSession } from "@/lib/auth-agent"

export async function currentAgent(): Promise<AuthAgentSession | null> {
  if (!authEnabled) return null
  const session = await auth()
  const agent = session?.user
  if (!agent?.id || agent.status !== "approved") return null
  return {
    id: agent.id,
    email: agent.email,
    name: agent.name,
    image: agent.image,
    role: agent.role,
    status: agent.status,
    tenantId: agent.tenantId,
    liveKitIdentity: agent.liveKitIdentity,
  }
}
