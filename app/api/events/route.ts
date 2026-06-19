import { NextResponse } from "next/server"
import { listLogs, distinctFilters, clearLogs as clearDbLogs } from "@/lib/logs-db"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function GET(req: Request) {
  const url = new URL(req.url)
  const limit = Number(url.searchParams.get("limit") ?? "100")
  const room = url.searchParams.get("room")
  const participant = url.searchParams.get("participant")
  const eventType = url.searchParams.get("type")
  const since = url.searchParams.get("since")
  const source = url.searchParams.get("source")

  const events = listLogs({
    limit,
    room: room || undefined,
    participant: participant || undefined,
    eventLike: eventType && eventType !== "all" ? eventType : undefined,
    source: source || undefined,
    sinceTs: since ? Number(since) : undefined,
  }).map((e) => ({
    id: e.id,
    event: e.event,
    createdAt: e.ts,
    room: e.room ?? undefined,
    participant: e.participant ?? undefined,
    source: e.source,
  }))

  const filters = distinctFilters()
  return NextResponse.json({ events, filters })
}

export async function DELETE(req: Request) {
  clearDbLogs()
  return NextResponse.json({ ok: true })
}
