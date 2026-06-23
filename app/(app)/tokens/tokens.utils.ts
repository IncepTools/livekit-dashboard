import type { Grants } from "./tokens.types"

export function isMetadataValid(metadata: string): boolean {
  if (!metadata.trim()) return true
  try {
    JSON.parse(metadata)
    return true
  } catch {
    return false
  }
}

export function buildPayload(args: {
  identity: string
  name: string
  exp: string
  room: string
  grants: Grants
  metadata: string
}) {
  const { identity, name, exp, room, grants, metadata } = args
  let meta: unknown = undefined
  try {
    meta = metadata.trim() ? JSON.parse(metadata) : undefined
  } catch {
    meta = undefined
  }
  return {
    identity,
    name: name || undefined,
    ttl: `${exp}s`,
    video: {
      ...(room ? { roomJoin: true, room } : {}),
      canPublish: grants.canPublish,
      canSubscribe: grants.canSubscribe,
      canPublishData: grants.canPublishData,
      ...(grants.canPublishSources.length ? { canPublishSources: grants.canPublishSources } : {}),
      ...(grants.canUpdateOwnMetadata ? { canUpdateOwnMetadata: true } : {}),
      ...(grants.hidden ? { hidden: true } : {}),
      ...(grants.roomCreate ? { roomCreate: true } : {}),
      ...(grants.roomList ? { roomList: true } : {}),
      ...(grants.roomAdmin ? { roomAdmin: true } : {}),
      ...(grants.roomRecord ? { roomRecord: true } : {}),
      ...(grants.ingressAdmin ? { ingressAdmin: true } : {}),
    },
    ...(grants.sipAdmin || grants.sipCall ? { sip: { admin: grants.sipAdmin, call: grants.sipCall } } : {}),
    ...(meta !== undefined ? { metadata: meta } : {}),
  }
}
