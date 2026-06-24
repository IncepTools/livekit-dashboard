import { createEnv } from "@t3-oss/env-nextjs"
import { z } from "zod"

/** Treat blank/whitespace-only strings as "unset" so defaults apply. */
const emptyToUndef = (v) => (typeof v === "string" && v.trim() === "" ? undefined : v)

/** Integer env with a fallback. Blank/unset → fallback; non-numeric → validation error. */
const intEnv = (fallback) =>
  z.preprocess(emptyToUndef, z.coerce.number().int().positive().default(fallback))

const TRUTHY = ["1", "true", "yes", "on"]
const parseBool = (v) =>
  typeof v === "string" && v.trim() !== "" ? TRUTHY.includes(v.trim().toLowerCase()) : undefined

/** Boolean env with a fallback (matches the legacy boolEnv() semantics). */
const boolEnv = (fallback) => z.preprocess(parseBool, z.boolean().default(fallback))

/** Tri-state boolean: blank/unset stays undefined so callers can derive their own default. */
const optBoolEnv = z.preprocess(parseBool, z.boolean().optional())

/** Comma-separated list → trimmed, non-empty entries. Blank/unset → []. */
const csvEnv = z
  .preprocess(emptyToUndef, z.string().optional())
  .transform((v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : []))

export const env = createEnv({
  /**
   * Variables available on both server and client (framework runtime flags).
   */
  shared: {
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  },

  /**
   * Server-only variables. Never exposed to the client.
   */
  server: {
    // LiveKit
    LIVEKIT_URL: z.string().optional(),
    LIVEKIT_CLIENT_URL: z.string().optional(),
    LIVEKIT_CLIENT_SIGNAL_PATH: z.string().optional(),
    LIVEKIT_WS_URL: z.string().optional(),
    LIVEKIT_API_KEY: z.string().optional(),
    LIVEKIT_API_SECRET: z.string().optional(),
    LIVEKIT_REGION: z.string().optional(),
    LIVEKIT_PROMETHEUS_URL: z.string().optional(),

    // Database
    DATABASE_URL: z.string().optional(),
    DATABASE_SSL: optBoolEnv,
    DB_PATH: z.string().optional(),
    LOGS_DB_PATH: z.string().optional(),
    METRICS_DB_PATH: z.string().optional(),

    // Logging toggles
    LOG_API_GETS: boolEnv(false),
    LOG_DB_EVENTS: boolEnv(true),

    // Metrics / retention (parsed to numbers with sane defaults)
    METRICS_RETENTION_MS: intEnv(24 * 60 * 60 * 1000),
    METRICS_SCRAPE_INTERVAL_MS: intEnv(15_000),
    LOGS_RETENTION_SECONDS: intEnv(14 * 24 * 60 * 60),

    // Cron
    CRON_SECRET: z.string().optional(),

    // Auth.js / NextAuth
    AUTH_ENABLED: optBoolEnv,
    AUTH_SECRET: z.string().optional(),
    AUTH_URL: z.string().optional(),
    AUTH_GOOGLE_ID: z.string().optional(),
    AUTH_GOOGLE_SECRET: z.string().optional(),
    AUTH_MICROSOFT_ENTRA_ID_ID: z.string().optional(),
    AUTH_MICROSOFT_ENTRA_ID_SECRET: z.string().optional(),
    AUTH_MICROSOFT_ENTRA_ID_ISSUER: z.string().optional(),
    AUTH_ALLOWED_TENANTS: csvEnv,
    AUTH_REQUIRE_TENANT: boolEnv(false),
    AUTH_TENANT_AUTO_APPROVE: boolEnv(true),
    AUTH_AGENT_AUTO_APPROVE: boolEnv(false),
    AUTH_APPROVED_EMAILS: csvEnv,
  },

  /**
   * Client variables. Must be prefixed with NEXT_PUBLIC_.
   */
  client: {
    NEXT_PUBLIC_LIVEKIT_URL: z.string().optional(),
    NEXT_PUBLIC_LIVEKIT_REGION: z.string().optional(),
    NEXT_PUBLIC_ASSET_PREFIX: z.string().optional(),
  },

  /**
   * Destructure values manually — Next.js edge runtimes and client bundles only
   * inline statically-referenced `process.env.*` keys.
   */
  runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
    LIVEKIT_URL: process.env.LIVEKIT_URL,
    LIVEKIT_CLIENT_URL: process.env.LIVEKIT_CLIENT_URL,
    LIVEKIT_CLIENT_SIGNAL_PATH: process.env.LIVEKIT_CLIENT_SIGNAL_PATH,
    LIVEKIT_WS_URL: process.env.LIVEKIT_WS_URL,
    LIVEKIT_API_KEY: process.env.LIVEKIT_API_KEY,
    LIVEKIT_API_SECRET: process.env.LIVEKIT_API_SECRET,
    LIVEKIT_REGION: process.env.LIVEKIT_REGION,
    LIVEKIT_PROMETHEUS_URL: process.env.LIVEKIT_PROMETHEUS_URL,
    DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_SSL: process.env.DATABASE_SSL,
    DB_PATH: process.env.DB_PATH,
    LOGS_DB_PATH: process.env.LOGS_DB_PATH,
    METRICS_DB_PATH: process.env.METRICS_DB_PATH,
    LOG_API_GETS: process.env.LOG_API_GETS,
    LOG_DB_EVENTS: process.env.LOG_DB_EVENTS,
    METRICS_RETENTION_MS: process.env.METRICS_RETENTION_MS,
    METRICS_SCRAPE_INTERVAL_MS: process.env.METRICS_SCRAPE_INTERVAL_MS,
    LOGS_RETENTION_SECONDS: process.env.LOGS_RETENTION_SECONDS,
    CRON_SECRET: process.env.CRON_SECRET,
    AUTH_ENABLED: process.env.AUTH_ENABLED,
    AUTH_SECRET: process.env.AUTH_SECRET,
    AUTH_URL: process.env.AUTH_URL,
    AUTH_GOOGLE_ID: process.env.AUTH_GOOGLE_ID,
    AUTH_GOOGLE_SECRET: process.env.AUTH_GOOGLE_SECRET,
    AUTH_MICROSOFT_ENTRA_ID_ID: process.env.AUTH_MICROSOFT_ENTRA_ID_ID,
    AUTH_MICROSOFT_ENTRA_ID_SECRET: process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET,
    AUTH_MICROSOFT_ENTRA_ID_ISSUER: process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER,
    AUTH_ALLOWED_TENANTS: process.env.AUTH_ALLOWED_TENANTS,
    AUTH_REQUIRE_TENANT: process.env.AUTH_REQUIRE_TENANT,
    AUTH_TENANT_AUTO_APPROVE: process.env.AUTH_TENANT_AUTO_APPROVE,
    AUTH_AGENT_AUTO_APPROVE: process.env.AUTH_AGENT_AUTO_APPROVE,
    AUTH_APPROVED_EMAILS: process.env.AUTH_APPROVED_EMAILS,
    NEXT_PUBLIC_LIVEKIT_URL: process.env.NEXT_PUBLIC_LIVEKIT_URL,
    NEXT_PUBLIC_LIVEKIT_REGION: process.env.NEXT_PUBLIC_LIVEKIT_REGION,
    NEXT_PUBLIC_ASSET_PREFIX: process.env.NEXT_PUBLIC_ASSET_PREFIX,
  },

  /**
   * Skip validation (e.g. Docker builds) with SKIP_ENV_VALIDATION=1.
   */
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,

  /**
   * Booleans/numbers/lists are normalized by the schemas above, so the raw
   * empty-string vs. undefined distinction no longer matters to callers.
   */
  emptyStringAsUndefined: false,
})
