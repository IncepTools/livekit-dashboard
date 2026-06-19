/**
 * Persistent webhook/log event store backed by Node's built-in SQLite.
 * Falls back to a temp path when LOGS_DB_PATH is not set.
 */

import { DatabaseSync } from "node:sqlite"
import { mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { tmpdir } from "node:os"

export type LogLevel = "info" | "warn" | "error"

export interface LogRow {
  id: string
  ts: number // epoch seconds
  source: "livekit" | "sip" | string
  level: LogLevel
  event: string
  room?: string | null
  participant?: string | null
  raw?: unknown
}

let db: DatabaseSync | null = null

function dbPath(): string {
  return process.env.LOGS_DB_PATH || join(tmpdir(), "livekit-dashboard", "logs.db")
}

function getDb(): DatabaseSync {
  if (db) return db
  const path = dbPath()
  mkdirSync(dirname(path), { recursive: true })
  const instance = new DatabaseSync(path)
  instance.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS logs (
      id           TEXT PRIMARY KEY,
      ts           INTEGER NOT NULL,
      source       TEXT    NOT NULL,
      level        TEXT    NOT NULL,
      event        TEXT    NOT NULL,
      room         TEXT,
      participant  TEXT,
      raw          TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_logs_ts           ON logs (ts);
    CREATE INDEX IF NOT EXISTS idx_logs_level_ts     ON logs (level, ts);
    CREATE INDEX IF NOT EXISTS idx_logs_source_ts    ON logs (source, ts);
    CREATE INDEX IF NOT EXISTS idx_logs_room_ts      ON logs (room, ts);
    CREATE INDEX IF NOT EXISTS idx_logs_participant  ON logs (participant, ts);
  `)
  db = instance
  return instance
}

export function insertLog(row: LogRow): void {
  const conn = getDb()
  const stmt = conn.prepare(
    `INSERT OR IGNORE INTO logs (id, ts, source, level, event, room, participant, raw)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  stmt.run(row.id, row.ts, row.source, row.level, row.event, row.room ?? null, row.participant ?? null, row.raw ? JSON.stringify(row.raw) : null)
}

export interface ListOptions {
  limit?: number
  room?: string | null
  participant?: string | null
  eventLike?: string | null
  source?: string | null
  sinceTs?: number | null // epoch seconds
}

export function listLogs(opts: ListOptions = {}): LogRow[] {
  const conn = getDb()
  const where: string[] = []
  const args: any[] = []
  if (opts.room) { where.push("room = ?"); args.push(opts.room) }
  if (opts.participant) { where.push("participant = ?"); args.push(opts.participant) }
  if (opts.source && opts.source !== "all") { where.push("source = ?"); args.push(opts.source) }
  if (opts.sinceTs) { where.push("ts >= ?"); args.push(opts.sinceTs) }
  if (opts.eventLike) { where.push("event LIKE ?"); args.push(`%${opts.eventLike}%`) }
  const sql = `SELECT id, ts, source, level, event, room, participant FROM logs ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY ts DESC LIMIT ?`
  args.push(Math.max(1, Math.min(1000, opts.limit ?? 100)))
  return conn.prepare(sql).all(...args) as LogRow[]
}

export function clearLogs(): void {
  getDb().exec("DELETE FROM logs")
}

/** Delete logs older than the given retention window (in seconds). */
export function pruneLogs(retainSeconds: number): void {
  const since = Math.floor(Date.now() / 1000) - Math.max(0, retainSeconds)
  getDb().prepare(`DELETE FROM logs WHERE ts < ?`).run(since)
}

export function distinctFilters(): { rooms: string[]; participants: string[]; eventTypes: string[]; sources: string[] } {
  const conn = getDb()
  const pick = (col: string) => (conn.prepare(`SELECT DISTINCT ${col} AS v FROM logs WHERE ${col} IS NOT NULL AND ${col} != '' ORDER BY 1 LIMIT 500`).all() as { v: string }[]).map(r => r.v)
  const rooms = pick("room")
  const participants = pick("participant")
  const eventTypes = (conn.prepare(`SELECT DISTINCT event AS v FROM logs ORDER BY 1 LIMIT 500`).all() as { v: string }[]).map(r => r.v)
  const sources = (conn.prepare(`SELECT DISTINCT source AS v FROM logs ORDER BY 1`).all() as { v: string }[]).map(r => r.v)
  return { rooms, participants, eventTypes, sources }
}

export function countsSince(windowSeconds: number): { info: number; warn: number; error: number } {
  const since = Math.floor(Date.now() / 1000) - Math.max(0, windowSeconds)
  const rows = getDb().prepare(
    `SELECT level, COUNT(*) AS c FROM logs WHERE ts >= ? GROUP BY level`,
  ).all(since) as Array<{ level: string; c: number }>
  const out = { info: 0, warn: 0, error: 0 }
  for (const r of rows) {
    if (r.level === "info" || r.level === "warn" || r.level === "error") (out as any)[r.level] = Number(r.c) || 0
  }
  return out
}

// --- Call/session analytics -------------------------------------------------

// A lightweight sessions table derived from webhook events.
// Tracks per-room call lifecycle and simple join/leave counters.
function ensureSessionsSchema(): void {
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      room            TEXT PRIMARY KEY,
      started_ts      INTEGER,
      ended_ts        INTEGER,
      joins           INTEGER NOT NULL DEFAULT 0,
      leaves          INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_started ON sessions(started_ts);
    CREATE INDEX IF NOT EXISTS idx_sessions_active  ON sessions(ended_ts);
  `)
}

export function noteRoomStarted(room: string, ts: number): void {
  if (!room) return
  ensureSessionsSchema()
  getDb().prepare(
    `INSERT INTO sessions (room, started_ts, ended_ts, joins, leaves)
     VALUES (?, ?, NULL, 0, 0)
     ON CONFLICT(room) DO UPDATE SET started_ts = COALESCE(sessions.started_ts, excluded.started_ts), ended_ts = NULL`,
  ).run(room, ts)
}

export function noteRoomFinished(room: string, ts: number): void {
  if (!room) return
  ensureSessionsSchema()
  getDb().prepare(`UPDATE sessions SET ended_ts = ? WHERE room = ?`).run(ts, room)
}

export function noteParticipantJoin(room: string, ts?: number): void {
  if (!room) return
  ensureSessionsSchema()
  const now = ts ?? Math.floor(Date.now() / 1000)
  getDb().prepare(
    `INSERT INTO sessions (room, started_ts, ended_ts, joins, leaves)
     VALUES (?, ?, NULL, 1, 0)
     ON CONFLICT(room) DO UPDATE SET joins = sessions.joins + 1, started_ts = COALESCE(sessions.started_ts, excluded.started_ts), ended_ts = NULL`,
  ).run(room, now)
}

export function noteParticipantLeave(room: string): void {
  if (!room) return
  ensureSessionsSchema()
  getDb().prepare(`UPDATE sessions SET leaves = sessions.leaves + 1 WHERE room = ?`).run(room)
}

export function sessionsSummary(windowSeconds: number): { active: number; finished: number; avgDurationSec: number } {
  ensureSessionsSchema()
  const now = Math.floor(Date.now() / 1000)
  const since = now - Math.max(0, windowSeconds)
  const rows = getDb().prepare(
    `SELECT COUNT(*) AS active FROM sessions WHERE ended_ts IS NULL`
  ).get() as { active: number }
  const fin = getDb().prepare(
    `SELECT AVG(ended_ts - started_ts) AS avgd, COUNT(*) AS c FROM sessions WHERE ended_ts IS NOT NULL AND started_ts IS NOT NULL AND started_ts >= ?`
  ).get(since) as { avgd: number | null; c: number }
  return { active: Number(rows.active) || 0, finished: Number(fin.c) || 0, avgDurationSec: Math.max(0, Math.floor(fin.avgd ?? 0)) }
}

export function countEventLikeSince(eventLike: string, windowSeconds: number): number {
  const since = Math.floor(Date.now() / 1000) - Math.max(0, windowSeconds)
  const r = getDb().prepare(`SELECT COUNT(*) AS c FROM logs WHERE ts >= ? AND event LIKE ?`).get(since, `%${eventLike}%`) as { c: number }
  return Number(r.c) || 0
}
