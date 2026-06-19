/**
 * Next.js instrumentation hook — runs once when the server process boots.
 * We use it to start the metrics collector immediately (so data is gathered
 * even before the first dashboard request) and to run periodic log retention.
 *
 * Runs only in the Node.js runtime, never on the Edge runtime.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return

  const { ensureCollector } = await import("@/lib/metrics-collector")
  ensureCollector()

  // Periodic log retention (the collector already prunes the metrics store).
  const { pruneLogs } = await import("@/lib/logs-db")
  const retainSeconds = Number(process.env.LOGS_RETENTION_SECONDS) || 14 * 24 * 60 * 60
  const g = globalThis as unknown as { __lkLogsPrune?: boolean }
  if (!g.__lkLogsPrune) {
    g.__lkLogsPrune = true
    try {
      pruneLogs(retainSeconds)
    } catch {
      // store may not be writable yet; ignore
    }
    const timer = setInterval(() => {
      try {
        pruneLogs(retainSeconds)
      } catch {
        // ignore
      }
    }, 60 * 60 * 1000)
    if (typeof timer.unref === "function") timer.unref()
  }
}
