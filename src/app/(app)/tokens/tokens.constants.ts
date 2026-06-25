import type { Grants, TokenType } from "./tokens.types"

export const TOKEN_TYPES = ["viewer", "publisher", "admin", "sip", "custom"] as const

export const PUBLISH_SOURCES = ["camera", "microphone", "screen_share", "screen_share_audio"] as const

export const PRESETS: Record<Exclude<TokenType, "custom">, Partial<Grants>> = {
  viewer: { canPublish: false, canSubscribe: true, canPublishData: false, canPublishSources: [], roomRecord: false, roomAdmin: false, sipCall: false, sipAdmin: false },
  publisher: { canPublish: true, canSubscribe: true, canPublishData: true, canPublishSources: ["camera", "microphone"], roomRecord: false, roomAdmin: false, sipCall: false, sipAdmin: false },
  admin: { canPublish: true, canSubscribe: true, canPublishData: true, canPublishSources: [...PUBLISH_SOURCES], canUpdateOwnMetadata: true, roomCreate: true, roomList: true, roomAdmin: true, roomRecord: true, ingressAdmin: true, sipAdmin: true, sipCall: true },
  sip: { canPublish: true, canSubscribe: true, canPublishData: true, canPublishSources: ["microphone"], sipCall: true, sipAdmin: true, roomAdmin: false, roomRecord: false },
}

export const DEFAULT_GRANTS: Grants = {
  canPublish: true,
  canSubscribe: true,
  canPublishData: true,
  canPublishSources: ["camera", "microphone"],
  canUpdateOwnMetadata: false,
  hidden: false,
  roomCreate: false,
  roomList: false,
  roomAdmin: false,
  roomRecord: false,
  ingressAdmin: false,
  sipAdmin: false,
  sipCall: false,
}

export const TYPE_HINT_KEYS: Record<TokenType, string> = {
  viewer: "tokens.hint.viewer",
  publisher: "tokens.hint.publisher",
  admin: "tokens.hint.admin",
  sip: "tokens.hint.sip",
  custom: "tokens.hint.custom",
}

export const TYPE_LABEL_KEYS: Record<TokenType, string> = {
  viewer: "tokens.viewer",
  publisher: "tokens.publisher",
  admin: "tokens.admin",
  sip: "tokens.sip",
  custom: "tokens.custom",
}

export const EXPIRY_OPTIONS: { value: string; labelKey: string }[] = [
  { value: "600", labelKey: "tokens.expiry.10m" },
  { value: "3600", labelKey: "tokens.expiry.1h" },
  { value: "21600", labelKey: "tokens.expiry.6h" },
  { value: "86400", labelKey: "tokens.expiry.1d" },
  { value: "604800", labelKey: "tokens.expiry.7d" },
]
