export interface AgentRuntimeConfig {
  agentName: string | null
  gender: string | null
  personality: string | null
  tone: string | null
  verbosity: string | null
  defaultCallPurpose: string | null
  systemContext: string | null
  script: string | null
  inboundInstructions: string | null
  outboundInstructions: string | null
  languageInstructions: string | null
  conversationRules: string | null
  callFlow: string | null
  knowledgeBase: string | null
  toolInstructions: string | null
  unknownResponse: string | null
  supportInfo: string | null
  safetyRules: string | null
  maxResponseSentences: number | null
  webhookUrl: string | null
  sttProvider: string | null
  ttsProvider: string | null
  sttLanguage: string | null
  ttsLanguage: string | null
  sttModel: string | null
  ttsModel: string | null
  ttsSpeaker: string | null
  enableNoiseSuppression: boolean | null
}

const stringFields = [
  "agentName",
  "gender",
  "personality",
  "tone",
  "verbosity",
  "defaultCallPurpose",
  "systemContext",
  "script",
  "inboundInstructions",
  "outboundInstructions",
  "languageInstructions",
  "conversationRules",
  "callFlow",
  "knowledgeBase",
  "toolInstructions",
  "unknownResponse",
  "supportInfo",
  "safetyRules",
  "webhookUrl",
  "sttProvider",
  "ttsProvider",
  "sttLanguage",
  "ttsLanguage",
  "sttModel",
  "ttsModel",
  "ttsSpeaker",
] as const

const boolFields = [
  "enableNoiseSuppression",
] as const

export const defaultAgentRuntimeConfig: AgentRuntimeConfig = {
  agentName: null,
  gender: null,
  personality: null,
  tone: null,
  verbosity: null,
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
  maxResponseSentences: null,
  webhookUrl: null,
  sttProvider: null,
  ttsProvider: null,
  sttLanguage: null,
  ttsLanguage: null,
  sttModel: null,
  ttsModel: null,
  ttsSpeaker: null,
  enableNoiseSuppression: null,
}

function rec(value: unknown): Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function text(value: unknown): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  const s = String(value).trim()
  return s ? s : null
}

function int(value: unknown): number | null | undefined {
  if (value === undefined) return undefined
  if (value === null || value === "") return null
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : undefined
}

function bool(value: unknown): boolean | null | undefined {
  if (value === undefined) return undefined
  if (value === null || value === "") return null
  if (typeof value === "boolean") return value
  if (typeof value === "string") {
    const s = value.trim().toLowerCase()
    if (s === "true" || s === "1" || s === "yes") return true
    if (s === "false" || s === "0" || s === "no") return false
  }
  return undefined
}

export function agentConfigFromMetadata(metadata: unknown): AgentRuntimeConfig {
  const config = rec(rec(metadata).agentConfig)
  return {
    ...defaultAgentRuntimeConfig,
    ...Object.fromEntries(stringFields.map((field) => [field, text(config[field]) ?? null])),
    ...Object.fromEntries(boolFields.map((field) => [field, bool(config[field]) ?? null])),
    maxResponseSentences: int(config.maxResponseSentences) ?? null,
  } as AgentRuntimeConfig
}

export function mergeAgentConfig(metadata: unknown, patch: unknown): Record<string, unknown> {
  const meta = rec(metadata)
  const current = agentConfigFromMetadata(meta)
  const body = rec(patch)
  const next: AgentRuntimeConfig = { ...current }

  for (const field of stringFields) {
    const value = text(body[field])
    if (value !== undefined) next[field] = value
  }

  const maxResponseSentences = int(body.maxResponseSentences)
  if (maxResponseSentences !== undefined) next.maxResponseSentences = maxResponseSentences
  for (const field of boolFields) {
    const value = bool(body[field])
    if (value !== undefined) next[field] = value
  }

  return {
    ...meta,
    agentConfig: next,
  }
}
