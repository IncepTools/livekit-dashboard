/**
 * Next.js instrumentation hook — runs once when the server process boots.
 * Initializes the relational store (Sequelize), starts the metrics collector,
 * and schedules periodic log retention. Node.js runtime only.
 */
import { env } from "@/env.mjs"

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return

  // Ensure the events/calls schema exists before traffic arrives.
  try {
    const { initDb } = await import("@/lib/db")
    const { dbDialect } = await import("@/lib/db/sequelize")
    const { logServerEvent } = await import("@/lib/server-logger")
    await initDb()
    await logServerEvent({
      source: "system",
      level: "info",
      event: "server.boot",
      message: `Log database ready (${dbDialect()})`,
      raw: {
        dialect: dbDialect(),
        databaseUrlConfigured: Boolean(env.DATABASE_URL),
        logsDbPath: env.DB_PATH || env.LOGS_DB_PATH || null,
      },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error(`[livekit-dashboard] failed to initialize log database: ${message}`)
    // store may be unavailable; routes guard their own DB access
  }

  const { ensureCollector } = await import("@/lib/metrics-collector")
  ensureCollector()

  // Periodic retention for the events store (the collector prunes metrics).
  const { eventsRepo } = await import("@/lib/db/repo")
  const retainSeconds = env.LOGS_RETENTION_SECONDS
  const g = globalThis as unknown as { __lkLogsPrune?: boolean }
  if (!g.__lkLogsPrune) {
    g.__lkLogsPrune = true
    void eventsRepo.pruneEvents(retainSeconds).catch(() => {})
    const timer = setInterval(() => void eventsRepo.pruneEvents(retainSeconds).catch(() => {}), 60 * 60 * 1000)
    if (typeof timer.unref === "function") timer.unref()
  }
}
