/**
 * Sequelize connection — the relational store for webhook events and call
 * operations. Defaults to a local SQLite file; set DATABASE_URL to point at
 * PostgreSQL instead (e.g. postgres://user:pass@host:5432/db).
 */

import pg from "pg"
import sqlite3 from "sqlite3"
import { Sequelize } from "sequelize"
import { mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { tmpdir } from "node:os"
import { env } from "@/env.mjs"

let sequelize: Sequelize | null = null

function sqlitePath(): string {
  return env.DB_PATH || env.LOGS_DB_PATH || join(tmpdir(), "livekit-dashboard", "app.db")
}

export function getSequelize(): Sequelize {
  if (sequelize) return sequelize

  const url = env.DATABASE_URL
  if (url && /^postgres(ql)?:\/\//.test(url)) {
    // SSL on by default for remote hosts (Supabase/managed PG); off for local.
    const isLocal = /@(localhost|127\.0\.0\.1)/.test(url)
    const useSsl = env.DATABASE_SSL ?? !isLocal
    sequelize = new Sequelize(url, {
      dialect: "postgres",
      dialectModule: pg,
      logging: false,
      pool: { max: 10, min: 0, idle: 10_000 },
      define: { underscored: true },
      dialectOptions: useSsl ? { ssl: { require: true, rejectUnauthorized: false } } : {},
    })
  } else {
    const storage = sqlitePath()
    mkdirSync(dirname(storage), { recursive: true })
    sequelize = new Sequelize({
      dialect: "sqlite",
      dialectModule: sqlite3,
      storage,
      logging: false,
      define: { underscored: true },
    })
  }

  return sequelize
}

export function dbDialect(): "postgres" | "sqlite" {
  return env.DATABASE_URL && /^postgres/.test(env.DATABASE_URL) ? "postgres" : "sqlite"
}
