/**
 * Local time-series store for LiveKit metrics, backed by Node's built-in
 * SQLite (node:sqlite). The collector writes one snapshot per scrape; the
 * dashboard reads latest values (KPI cards) and recent windows (charts).
 *
 * Persist across restarts by setting METRICS_DB_PATH to a path on a mounted
 * volume; otherwise it defaults to a temp directory (ephemeral).
 */

import { DatabaseSync } from "node:sqlite"
import { mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { tmpdir } from "node:os"
import { env } from "@/env.mjs"

export interface Snapshot {
  [metric: string]: number
}

let db: DatabaseSync | null = null

function dbPath(): string {
  return env.METRICS_DB_PATH || join(tmpdir(), "livekit-dashboard", "metrics.db")
}

function getDb(): DatabaseSync {
  if (db) return db
  const path = dbPath()
  mkdirSync(dirname(path), { recursive: true })
  const instance = new DatabaseSync(path)
  // WAL + relaxed sync for fast, concurrent reads while the collector writes;
  // busy_timeout avoids SQLITE_BUSY under overlapping access.
  instance.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS samples (
      ts    INTEGER NOT NULL,
      name  TEXT    NOT NULL,
      value REAL    NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_samples_name_ts ON samples (name, ts);
  `)
  db = instance
  return instance
}

/** Insert one timestamped snapshot (one row per metric key). */
export function insertSnapshot(ts: number, snapshot: Snapshot): void {
  const conn = getDb()
  const stmt = conn.prepare("INSERT INTO samples (ts, name, value) VALUES (?, ?, ?)")
  for (const [name, value] of Object.entries(snapshot)) {
    if (typeof value === "number" && Number.isFinite(value)) stmt.run(ts, name, value)
  }
}

/** Latest value (and its timestamp) for every metric. */
export function latestAll(): Record<string, { value: number; ts: number }> {
  const rows = getDb()
    .prepare(
      `SELECT s.name, s.value, s.ts
         FROM samples s
         JOIN (SELECT name, MAX(ts) AS mts FROM samples GROUP BY name) m
           ON s.name = m.name AND s.ts = m.mts`,
    )
    .all() as Array<{ name: string; value: number; ts: number }>
  const out: Record<string, { value: number; ts: number }> = {}
  for (const r of rows) out[r.name] = { value: r.value, ts: r.ts }
  return out
}

/** Time-ordered samples for one metric within the last `windowMs`. */
export function series(name: string, windowMs: number): Array<{ ts: number; value: number }> {
  const since = Date.now() - windowMs
  return getDb()
    .prepare("SELECT ts, value FROM samples WHERE name = ? AND ts >= ? ORDER BY ts ASC")
    .all(name, since) as Array<{ ts: number; value: number }>
}

/** Drop samples older than `windowMs` to bound the database size. */
export function prune(windowMs: number): void {
  getDb()
    .prepare("DELETE FROM samples WHERE ts < ?")
    .run(Date.now() - windowMs)
}
