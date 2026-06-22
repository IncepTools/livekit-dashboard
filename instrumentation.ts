/**
 * Next.js instrumentation hook — runs once when the server process boots.
 * Initializes the relational store (Sequelize), starts the metrics collector,
 * and schedules periodic log retention. Node.js runtime only.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return

  // Ensure the events/calls schema exists before traffic arrives.
  try {
    const { initDb } = await import("@/lib/db")
    await initDb()
  } catch {
    // store may be unavailable; routes guard their own DB access
  }

  const { ensureCollector } = await import("@/lib/metrics-collector")
  ensureCollector()

  // Periodic retention for the events store (the collector prunes metrics).
  const { pruneEvents } = await import("@/lib/db/repo")
  const retainSeconds = Number(process.env.LOGS_RETENTION_SECONDS) || 14 * 24 * 60 * 60
  const g = globalThis as unknown as { __lkLogsPrune?: boolean }
  if (!g.__lkLogsPrune) {
    g.__lkLogsPrune = true
    void pruneEvents(retainSeconds).catch(() => {})
    const timer = setInterval(() => void pruneEvents(retainSeconds).catch(() => {}), 60 * 60 * 1000)
    if (typeof timer.unref === "function") timer.unref()
  }
}
