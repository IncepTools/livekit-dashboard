/**
 * Relational store bootstrap: registers Sequelize models and ensures the
 * schema exists. initDb() is idempotent and safe to call from request paths
 * and the boot instrumentation hook.
 */

import { getSequelize } from "./sequelize"
import { initWebhookEvent, WebhookEvent } from "./models/webhook-event"
import { initCall, Call } from "./models/call"

export { WebhookEvent } from "./models/webhook-event"
export { Call } from "./models/call"
export type { EventSource, EventLevel } from "./models/webhook-event"
export type { CallDirection, CallStatus } from "./models/call"

let ready: Promise<void> | null = null

export function initDb(): Promise<void> {
  if (ready) return ready
  ready = (async () => {
    const sequelize = getSequelize()
    initWebhookEvent(sequelize)
    initCall(sequelize)
    // Sync each model explicitly (CREATE TABLE IF NOT EXISTS). We avoid both
    // alter:true (unreliable on SQLite) and sequelize.sync() (iterates the
    // model map by name, which production minification mangles).
    await WebhookEvent.sync()
    await Call.sync()
  })().catch((err) => {
    // Don't cache a rejected init — allow the next request to retry.
    ready = null
    throw err
  })
  return ready
}

/** Await schema readiness, returning the models. */
export async function db() {
  await initDb()
  return { WebhookEvent, Call }
}
