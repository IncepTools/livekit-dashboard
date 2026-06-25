/**
 * LiveKitWebhookContext — parses a raw LiveKit webhook event once into the
 * typed values every handler needs. This replaces the block of inline parsing
 * that used to sit at the top of the webhook route's handler.
 */

import type { WebhookEvent } from "livekit-server-sdk"
import { parseMaybeJson } from "@/lib/call-crm"
import type { CallDirection } from "@/lib/db/models/call"
import {
  attr,
  isAnsweredSipCallStatus,
  isSipIdentity,
  normalizedSipCallStatus,
  PARTICIPANT_KIND_SIP,
  SIP_CALL_ID_KEYS,
  SIP_REMOTE_NUMBER_KEYS,
  SIP_TRUNK_ID_KEYS,
  SIP_TRUNK_NUMBER_KEYS,
} from "@/lib/livekit/participant"

const TERMINATING_EVENTS = ["participant_left", "participant_connection_aborted", "room_finished"] as const

export class LiveKitWebhookContext {
  readonly raw: WebhookEvent
  readonly eventId: string | null
  readonly event: string
  readonly room: string | null
  readonly participant: string | null
  readonly participantSid: string | null
  /** Real participant name only — never the identity. */
  readonly participantName: string | null
  readonly attrs: Record<string, string>
  readonly sipCallId: string | null
  readonly trunkId: string | null
  /** The remote party's number (sip.phoneNumber). */
  readonly remoteNumber: string | null
  /** Our own trunk number (sip.trunkPhoneNumber). */
  readonly trunkNumber: string | null
  readonly sipCallStatus: string | null
  readonly sipAnswered: boolean
  readonly isSip: boolean
  readonly ts: number
  readonly happenedAt: Date
  readonly roomMetadata: unknown
  readonly participantMetadata: unknown

  constructor(ev: WebhookEvent) {
    const participant = ev.participant as
      | { identity?: string; sid?: string; name?: string; kind?: number; metadata?: string; attributes?: Record<string, string> }
      | undefined

    this.raw = ev
    this.eventId = ev.id ?? null
    this.event = ev.event ?? "unknown"
    this.room = ev.room?.name ?? null
    this.participant = participant?.identity ?? null
    this.participantSid = participant?.sid ?? null
    this.participantName = participant?.name?.trim() || null
    this.attrs = (participant?.attributes ?? {}) as Record<string, string>
    this.sipCallId = attr(this.attrs, ...SIP_CALL_ID_KEYS)
    this.trunkId = attr(this.attrs, ...SIP_TRUNK_ID_KEYS)
    this.remoteNumber = attr(this.attrs, ...SIP_REMOTE_NUMBER_KEYS)
    this.trunkNumber = attr(this.attrs, ...SIP_TRUNK_NUMBER_KEYS)
    this.sipCallStatus = normalizedSipCallStatus(this.attrs)
    this.sipAnswered = isAnsweredSipCallStatus(this.sipCallStatus)
    this.isSip = Boolean(this.sipCallId) || participant?.kind === PARTICIPANT_KIND_SIP || isSipIdentity(this.participant)
    this.ts = Number(ev.createdAt ?? Math.floor(Date.now() / 1000))
    this.happenedAt = new Date(this.ts * 1000)
    this.roomMetadata = parseMaybeJson((ev.room as { metadata?: string } | undefined)?.metadata)
    this.participantMetadata = parseMaybeJson(participant?.metadata)
  }

  /**
   * Direction-resolved caller/callee numbers (SIP only; both null for agents).
   * Outbound: we dial the remote party, so to = remote, from = our trunk.
   * Inbound:  the remote party dials our trunk, so from = remote, to = trunk.
   */
  fromToFor(direction: CallDirection): { fromNumber: string | undefined; toNumber: string | undefined } {
    if (!this.isSip) return { fromNumber: undefined, toNumber: undefined }
    return direction === "outbound"
      ? { fromNumber: this.trunkNumber ?? undefined, toNumber: this.remoteNumber ?? undefined }
      : { fromNumber: this.remoteNumber ?? undefined, toNumber: this.trunkNumber ?? undefined }
  }

  /**
   * Whether a room-level fallback lookup is allowed when no call matches by SIP
   * id / participant. Agent (non-SIP) events always allow it; SIP events only
   * on the terminating events (a participant_left/aborted/room_finished must be
   * able to find the open call to close it).
   */
  get allowRoomFallback(): boolean {
    return !this.isSip || (TERMINATING_EVENTS as readonly string[]).includes(this.event)
  }
}
