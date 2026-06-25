import { NextResponse } from "next/server"
import { eventsRepo } from "@/lib/db/repo"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

async function handleGET(req: Request) {
  const url = new URL(req.url)
  const num = (k: string, d: number) => {
    const v = Number(url.searchParams.get(k))
    return Number.isFinite(v) && v > 0 ? v : d
  }

  try {
    const [result, facets] = await Promise.all([
      eventsRepo.listEvents({
        page: num("page", 1),
        pageSize: num("pageSize", 50),
        level: url.searchParams.get("level"),
        source: url.searchParams.get("source"),
        room: url.searchParams.get("room"),
        event: url.searchParams.get("type") || url.searchParams.get("event"),
        q: url.searchParams.get("q"),
        sinceTs: url.searchParams.get("since") ? Number(url.searchParams.get("since")) : null,
      }),
      eventsRepo.eventFacets(),
    ])

    // `events`: rich rows (with raw payload); `filters`: facet lists for the UI.
    return NextResponse.json({
      events: result.events,
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
      totalPages: result.totalPages,
      filters: facets,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load events", events: [], total: 0, filters: { rooms: [], eventTypes: [], sources: [], participants: [] } },
      { status: 500 },
    )
  }
}

async function handleDELETE(_req: Request) {
  try {
    await eventsRepo.clearEvents()
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 })
  }
}

export const GET = withApiLogging("api.events.list", handleGET)
export const DELETE = withApiLogging("api.events.clear", handleDELETE)
