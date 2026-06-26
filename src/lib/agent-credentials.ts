/**
 * API credentials for service (AI) agents. The secret is shown exactly once at
 * creation and only ever persisted as a SHA-256 hash. Agents authenticate with
 * `Authorization: Bearer <keyId>:<secret>`.
 */

import { createHash, randomBytes, timingSafeEqual } from "node:crypto"

export interface GeneratedCredentials {
  keyId: string
  secret: string
  secretHash: string
}

function base62(bytes: Buffer): string {
  const alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
  let out = ""
  for (const b of bytes) out += alphabet[b % 62]
  return out
}

export function hashSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex")
}

export function generateCredentials(): GeneratedCredentials {
  const keyId = `ak_live_${base62(randomBytes(16))}`
  const secret = `sk_live_${randomBytes(32).toString("base64url")}`
  return { keyId, secret, secretHash: hashSecret(secret) }
}

/** Parse `Authorization: Bearer <keyId>:<secret>` → { keyId, secret } or null. */
export function parseAgentAuthorization(header: string | null): { keyId: string; secret: string } | null {
  if (!header) return null
  const match = header.match(/^Bearer\s+(.+)$/i)
  const token = match?.[1]?.trim()
  if (!token) return null
  const sep = token.indexOf(":")
  if (sep <= 0 || sep === token.length - 1) return null
  return { keyId: token.slice(0, sep), secret: token.slice(sep + 1) }
}

/** Parse service-agent credentials from common machine-to-machine headers. */
export function parseAgentCredentials(headers: Headers): { keyId: string; secret: string } | null {
  const bearer = parseAgentAuthorization(headers.get("authorization"))
  if (bearer) return bearer

  const keyId = headers.get("x-agent-api-key")
    ?? headers.get("x-api-key")
    ?? headers.get("x-livekit-agent-api-key")
  const secret = headers.get("x-agent-api-secret")
    ?? headers.get("x-api-secret")
    ?? headers.get("x-livekit-agent-api-secret")
  if (!keyId?.trim() || !secret?.trim()) return null
  return { keyId: keyId.trim(), secret: secret.trim() }
}

/** Constant-time comparison of a presented secret against a stored hash. */
export function secretMatchesHash(secret: string, storedHash: string | null): boolean {
  if (!storedHash) return false
  const presented = Buffer.from(hashSecret(secret))
  const stored = Buffer.from(storedHash)
  return presented.length === stored.length && timingSafeEqual(presented, stored)
}
