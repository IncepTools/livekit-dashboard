/**
 * Maps a LiveKit participant identity to a stable agents-table row. Calls store
 * the agent's `uuid` (resolved here), never the raw LiveKit identity. When an
 * identity is unseen, an "unmapped" row is created (email null) so it surfaces
 * on the Agents page and can be reconciled later. SIP/empty identities are not
 * agents and resolve to null.
 */

import { randomUUID } from "node:crypto"
import { db } from "@/lib/db"
import type { AgentAttrs } from "@/lib/db/models/agent"

export interface ResolvedAgent {
  uuid: string
  name: string | null
  liveKitIdentity: string
  status: AgentAttrs["status"]
}

function isSipIdentity(value: string): boolean {
  return /^sip[_-]/i.test(value)
}

function canonicalAgentIdentity(value: string): string {
  const trimmed = value.trim()
  const match = trimmed.match(/^(agent-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:-.+)?$/i)
  return match?.[1] ?? trimmed
}

/** A usable display name, or null when only the identity is available. */
function cleanName(name: string | null | undefined, ...identities: string[]): string | null {
  const trimmed = name?.trim()
  return trimmed && !identities.includes(trimmed) ? trimmed : null
}

export async function resolveAgentByIdentity(
  identity: string | null | undefined,
  name?: string | null,
): Promise<ResolvedAgent | null> {
  const id = (identity || "").trim()
  if (!id || isSipIdentity(id)) return null
  const canonicalId = canonicalAgentIdentity(id)

  const { Agent } = await db()
  const display = cleanName(name, id, canonicalId)

  const [row] = await Agent.findOrCreate({
    where: { liveKitIdentity: canonicalId },
    defaults: {
      uuid: randomUUID(),
      email: null,
      name: display,
      provider: "livekit",
      liveKitIdentity: canonicalId,
      status: "unmapped",
      role: "agent",
    },
  })

  // Backfill a display name once we learn one (e.g. webhook arrived before name).
  if (display && !row.name) {
    await row.update({ name: display })
  }

  const json = row.toJSON() as AgentAttrs
  return { uuid: json.uuid, name: json.name, liveKitIdentity: json.liveKitIdentity, status: json.status }
}
