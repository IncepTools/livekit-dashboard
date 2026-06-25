export interface EventRow {
  id: string
  ts: number
  source: string
  level: "info" | "warn" | "error"
  event: string
  room: string | null
  participant: string | null
  callId: string | null
  sipCallId: string | null
  message: string | null
  raw: unknown
}

export interface Facets {
  rooms: string[]
  eventTypes: string[]
  sources: string[]
}
