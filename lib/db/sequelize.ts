/**
 * Sequelize connection — the relational store for webhook events and call
 * operations. Defaults to a local SQLite file; set DATABASE_URL to point at
 * PostgreSQL instead (e.g. postgres://user:pass@host:5432/db).
 */

import { Sequelize } from "sequelize"
import { mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { tmpdir } from "node:os"

let sequelize: Sequelize | null = null

function sqlitePath(): string {
  return process.env.DB_PATH || process.env.LOGS_DB_PATH || join(tmpdir(), "livekit-dashboard", "app.db")
}

export function getSequelize(): Sequelize {
  if (sequelize) return sequelize

  const url = process.env.DATABASE_URL
  if (url && /^postgres(ql)?:\/\//.test(url)) {
    sequelize = new Sequelize(url, {
      dialect: "postgres",
      logging: false,
      pool: { max: 10, min: 0, idle: 10_000 },
      define: { underscored: true },
    })
  } else {
    const storage = sqlitePath()
    mkdirSync(dirname(storage), { recursive: true })
    sequelize = new Sequelize({
      dialect: "sqlite",
      storage,
      logging: false,
      define: { underscored: true },
    })
  }

  return sequelize
}

export function dbDialect(): "postgres" | "sqlite" {
  return process.env.DATABASE_URL && /^postgres/.test(process.env.DATABASE_URL) ? "postgres" : "sqlite"
}
