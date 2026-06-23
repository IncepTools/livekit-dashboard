export interface CallEvent {
  id: string
  ts: number
  source: string
  level: string
  event: string
  message: string | null
  room: string | null
  participant: string | null
}
