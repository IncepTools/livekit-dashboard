/**
 * Pure parsing primitives for LiveKit participants / SIP attributes.
 *
 * These are the single source of truth shared by the webhook handlers
 * (lib/livekit/handlers/*) and the poll-based reconciler (lib/call-sync.ts).
 * Keep them dependency-free so both event-driven and state-driven callers can
 * reuse them without pulling in the DB layer.
 */

// LiveKit ParticipantInfo_Kind.SIP === 3
export const PARTICIPANT_KIND_SIP = 3

// Attribute key fallbacks — LiveKit/SIP emit the same value under several
// spellings depending on version. Order matters: first non-empty wins.
export const SIP_CALL_ID_KEYS = ["sip.callID", "sip.callId", "sip.call_id", "sipCallId", "sipCallID"] as const
export const SIP_TRUNK_ID_KEYS = ["sip.trunkID", "sip.trunkId", "sip.trunk_id", "sipTrunkId", "sipTrunkID"] as const
// sip.phoneNumber is always the REMOTE party; sip.trunkPhoneNumber is our own trunk.
export const SIP_REMOTE_NUMBER_KEYS = ["sip.phoneNumber", "sip.callFrom", "sip.call.from", "sipPhoneNumber"] as const
export const SIP_TRUNK_NUMBER_KEYS = ["sip.trunkPhoneNumber", "sip.callTo", "sip.call.to", "sipTrunkPhoneNumber"] as const
export const SIP_CALL_STATUS_KEYS = ["sip.callStatus", "sip.call_status", "sipCallStatus", "callStatus"] as const

const ANSWERED_SIP_STATUSES = ["active", "answered", "connected", "in_progress", "bridged"] as const

export function attr(attrs: Record<string, string>, ...keys: string[]): string | null {
  for (const k of keys) {
    const v = attrs[k]
    if (v) return v
  }
  return null
}

export function isSipIdentity(value: string | null | undefined): boolean {
  return Boolean(value && /^sip[_-]/i.test(value))
}

export function isSipParticipant(p: {
  kind?: number
  identity?: string | null
  attributes?: Record<string, string>
}): boolean {
  return (
    p.kind === PARTICIPANT_KIND_SIP ||
    isSipIdentity(p.identity) ||
    Boolean(attr(p.attributes ?? {}, ...SIP_CALL_ID_KEYS))
  )
}

export function normalizedSipCallStatus(attrs: Record<string, string>): string | null {
  const value = attr(attrs, ...SIP_CALL_STATUS_KEYS)
  return value ? value.trim().toLowerCase().replace(/[\s-]+/g, "_") : null
}

export function isAnsweredSipCallStatus(status: string | null): boolean {
  return Boolean(status && (ANSWERED_SIP_STATUSES as readonly string[]).includes(status))
}
