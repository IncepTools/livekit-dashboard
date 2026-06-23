/**
 * LiveKit Server SDK Configuration & Initialization
 *
 * This module initializes and manages LiveKit SDK clients for:
 * - Room management (RoomServiceClient)
 * - Access token generation (AccessToken)
 * - Webhook validation (WebhookReceiver)
 * - Egress recording (EgressClient)
 * - SIP trunks & dispatch rules (SipClient)
 *
 * All clients require LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET env vars.
 */

import {
  AccessToken,
  RoomServiceClient,
  WebhookReceiver,
  EgressClient,
  SipClient,
  type VideoGrant,
} from 'livekit-server-sdk'
import { toHttpLiveKitUrl, toWebsocketLiveKitUrl } from '@/lib/livekit-url'

// Configuration interface
export interface LiveKitConfig {
  url: string | undefined
  clientUrl: string | undefined
  clientSignalPath: "auto" | "v0" | "v1"
  apiKey: string | undefined
  apiSecret: string | undefined
  region: string
}

// Token grants interface for creating access tokens
export interface TokenGrants {
  identity: string
  room?: string
  canPublish?: boolean
  canSubscribe?: boolean
  canPublishData?: boolean
  canPublishSources?: string[]
  canUpdateOwnMetadata?: boolean
  hidden?: boolean
  roomCreate?: boolean
  roomList?: boolean
  roomAdmin?: boolean
  roomRecord?: boolean
  ingressAdmin?: boolean
  sipAdmin?: boolean
  sipCall?: boolean
  ttlSeconds?: number
  name?: string
  metadata?: string
}

/**
 * Get LiveKit configuration from environment variables
 */
export function getLiveKitConfig(): LiveKitConfig {
  const url = toHttpLiveKitUrl(process.env.LIVEKIT_URL)
  const clientUrl =
    toWebsocketLiveKitUrl(process.env.LIVEKIT_CLIENT_URL) ??
    toWebsocketLiveKitUrl(process.env.NEXT_PUBLIC_LIVEKIT_URL) ??
    toWebsocketLiveKitUrl(process.env.LIVEKIT_WS_URL) ??
    toWebsocketLiveKitUrl(url)
  const signalPath = normalizeClientSignalPath(process.env.LIVEKIT_CLIENT_SIGNAL_PATH)

  return {
    url,
    clientUrl,
    clientSignalPath: signalPath,
    apiKey: process.env.LIVEKIT_API_KEY,
    apiSecret: process.env.LIVEKIT_API_SECRET,
    region: process.env.LIVEKIT_REGION ?? 'auto',
  }
}

function normalizeClientSignalPath(value?: string): "auto" | "v0" | "v1" {
  switch (value?.trim().toLowerCase()) {
    case "v0":
    case "legacy":
    case "rtc":
      return "v0"
    case "v1":
    case "rtc/v1":
      return "v1"
    default:
      return "auto"
  }
}

function liveKitPath(url: string, path: string): string {
  const parsed = new URL(url)
  parsed.pathname = `${parsed.pathname.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`
  parsed.search = ""
  return parsed.toString()
}

let signalPathCache: { url: string; path: Promise<"v0" | "v1"> } | null = null

export async function getLiveKitClientSignalPath(): Promise<"v0" | "v1"> {
  const cfg = getLiveKitConfig()
  if (cfg.clientSignalPath !== "auto") return cfg.clientSignalPath
  if (!cfg.url) return "v1"

  if (signalPathCache?.url === cfg.url) return signalPathCache.path

  signalPathCache = {
    url: cfg.url,
    path: detectLiveKitClientSignalPath(cfg.url),
  }
  return signalPathCache.path
}

async function detectLiveKitClientSignalPath(url: string): Promise<"v0" | "v1"> {
  try {
    const res = await fetch(liveKitPath(url, "/rtc/v1/validate"), {
      signal: AbortSignal.timeout(2000),
    })
    return res.status === 404 ? "v0" : "v1"
  } catch {
    return "v1"
  }
}

/**
 * Check if LiveKit is properly configured
 */
export function isLiveKitConfigured(): boolean {
  const cfg = getLiveKitConfig()
  return Boolean(cfg.url && cfg.apiKey && cfg.apiSecret)
}

/**
 * URL of the LiveKit server's Prometheus /metrics endpoint, if exposed.
 * Set LIVEKIT_PROMETHEUS_URL (e.g. http://livekit-host:6789/metrics) after
 * enabling `prometheus_port` in the LiveKit server config.
 */
export function getPrometheusUrl(): string | undefined {
  return process.env.LIVEKIT_PROMETHEUS_URL || undefined
}

/**
 * Get or create RoomServiceClient singleton
 * Used for: listRooms, deleteRoom, listParticipants, removeParticipant, mutePublishedTrack
 */
let roomServiceInstance: RoomServiceClient | null = null

export function getRoomService(): RoomServiceClient {
  if (roomServiceInstance) {
    return roomServiceInstance
  }

  const cfg = getLiveKitConfig()
  if (!isLiveKitConfigured()) {
    throw new Error('LiveKit is not configured. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET.')
  }

  roomServiceInstance = new RoomServiceClient(cfg.url!, cfg.apiKey, cfg.apiSecret)
  return roomServiceInstance
}

/**
 * Get or create EgressClient singleton
 * Used for: listEgress, startRoomCompositeEgress, stopEgress
 */
let egressClientInstance: EgressClient | null = null

export function getEgressClient(): EgressClient {
  if (egressClientInstance) {
    return egressClientInstance
  }

  const cfg = getLiveKitConfig()
  if (!isLiveKitConfigured()) {
    throw new Error('LiveKit is not configured. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET.')
  }

  egressClientInstance = new EgressClient(cfg.url!, cfg.apiKey, cfg.apiSecret)
  return egressClientInstance
}

/**
 * Get or create SipClient singleton
 * Used for: list/create/delete SIP inbound & outbound trunks, dispatch rules, SIP participants
 */
let sipClientInstance: SipClient | null = null

export function getSipClient(): SipClient {
  if (sipClientInstance) {
    return sipClientInstance
  }

  const cfg = getLiveKitConfig()
  if (!isLiveKitConfigured()) {
    throw new Error('LiveKit is not configured. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET.')
  }

  sipClientInstance = new SipClient(cfg.url!, cfg.apiKey, cfg.apiSecret)
  return sipClientInstance
}

/**
 * Get or create WebhookReceiver singleton
 * Used for: receive and validate LiveKit webhook events
 */
let webhookReceiverInstance: WebhookReceiver | null = null

export function getWebhookReceiver(): WebhookReceiver {
  if (webhookReceiverInstance) {
    return webhookReceiverInstance
  }

  const cfg = getLiveKitConfig()
  if (!isLiveKitConfigured()) {
    throw new Error('LiveKit is not configured. Set LIVEKIT_API_KEY and LIVEKIT_API_SECRET.')
  }

  webhookReceiverInstance = new WebhookReceiver(cfg.apiKey!, cfg.apiSecret!)
  return webhookReceiverInstance
}

/**
 * Create an access token for a participant to join a room
 *
 * @param grants Token grants (identity, room, permissions, ttl)
 * @returns JWT token string
 *
 * Example:
 *   const token = await createAccessToken({
 *     identity: 'user-123',
 *     room: 'my-room',
 *     canPublish: true,
 *     canSubscribe: true,
 *     ttlSeconds: 3600,
 *   })
 */
export async function createAccessToken(grants: TokenGrants): Promise<string> {
  const cfg = getLiveKitConfig()
  if (!isLiveKitConfigured()) {
    throw new Error('LiveKit is not configured. Set LIVEKIT_API_KEY and LIVEKIT_API_SECRET.')
  }

  if (!grants.identity) {
    throw new Error('Token grants must include identity.')
  }

  const at = new AccessToken(cfg.apiKey, cfg.apiSecret, {
    identity: grants.identity,
    name: grants.name,
    metadata: grants.metadata,
    ttl: grants.ttlSeconds ? Math.floor(grants.ttlSeconds) : 6 * 60 * 60, // default 6 hours
  })

  // Build the full video grant. roomJoin is only meaningful with a room, so we
  // omit it for pure admin/SIP service tokens that don't join a specific room.
  const videoGrant: VideoGrant = {
    canPublish: grants.canPublish ?? false,
    canSubscribe: grants.canSubscribe ?? false,
    canPublishData: grants.canPublishData ?? false,
    canPublishSources: grants.canPublishSources?.length ? (grants.canPublishSources as unknown as VideoGrant["canPublishSources"]) : undefined,
    canUpdateOwnMetadata: grants.canUpdateOwnMetadata ?? false,
    hidden: grants.hidden ?? false,
    roomCreate: grants.roomCreate ?? false,
    roomList: grants.roomList ?? false,
    roomAdmin: grants.roomAdmin ?? false,
    roomRecord: grants.roomRecord ?? false,
    ingressAdmin: grants.ingressAdmin ?? false,
  }
  if (grants.room) {
    videoGrant.roomJoin = true
    videoGrant.room = grants.room
  }
  at.addGrant(videoGrant)

  if (grants.sipAdmin || grants.sipCall) {
    at.addSIPGrant({ admin: grants.sipAdmin ?? false, call: grants.sipCall ?? false })
  }

  return await at.toJwt()
}
