import type { EventRow } from "./logs.types"

interface BuildParamsInput {
  page: number
  pageSize: number
  level: string
  source: string
  room: string
  type: string
  q: string
}

export function buildEventParams({ page, pageSize, level, source, room, type, q }: BuildParamsInput): URLSearchParams {
  const p = new URLSearchParams()
  p.set("page", String(page))
  p.set("pageSize", String(pageSize))
  if (level !== "all") p.set("level", level)
  if (source !== "all") p.set("source", source)
  if (room !== "all") p.set("room", room)
  if (type !== "all") p.set("type", type)
  if (q) p.set("q", q)
  return p
}

export function exportEventsJson(events: EventRow[]) {
  const blob = new Blob([JSON.stringify(events, null, 2)], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `livekit-events-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}
