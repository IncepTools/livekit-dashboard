/**
 * Pure JSON / value helpers shared across the repository modules. No DB, no
 * domain knowledge — coercion, deep-merge, and additive array-merge primitives
 * used when folding webhook/CRM patches into the stored JSON columns.
 */

export type JsonRecord = Record<string, unknown>

export function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

export function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && value.trim()) {
    const n = Number(value)
    if (Number.isFinite(n)) return n
  }
  return null
}

export function str(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim()
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return null
}

export function rec(value: unknown): JsonRecord {
  return isRecord(value) ? value : {}
}

export function stripUndefined<T extends Record<string, unknown>>(input: T): Partial<T> {
  const out: Partial<T> = {}
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) out[key as keyof T] = value as T[keyof T]
  }
  return out
}

export function deepMerge(existing: unknown, incoming: unknown): unknown {
  if (incoming === undefined) return existing
  if (incoming === null) return existing ?? null
  if (!isRecord(existing) || !isRecord(incoming)) return incoming
  const out: JsonRecord = { ...existing }
  for (const [key, value] of Object.entries(incoming)) {
    out[key] = deepMerge(out[key], value)
  }
  return out
}

export function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  if (value === undefined || value === null) return []
  return [value]
}

function itemKey(value: unknown): string {
  if (isRecord(value)) {
    const id = value.id ?? value.messageId ?? value.sid ?? value.key ?? value.label ?? value.name
    if (id) return String(id)
    const at = value.at ?? value.ts ?? value.time ?? value.createdAt
    const text = value.text ?? value.content ?? value.message
    const role = value.role ?? value.speaker
    if (at || text || role) return `${String(at ?? "")}|${String(role ?? "")}|${String(text ?? "")}`
  }
  return JSON.stringify(value)
}

export function mergeArray(existing: unknown, incoming: unknown): unknown[] {
  const out = asArray(existing)
  const seen = new Set(out.map(itemKey))
  for (const item of asArray(incoming)) {
    const key = itemKey(item)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(item)
  }
  return out
}

export function dateMs(value: unknown): number | null {
  if (value instanceof Date) {
    const ms = value.getTime()
    return Number.isNaN(ms) ? null : ms
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 1e12 ? value : value * 1000
  }
  if (typeof value === "string" && value.trim()) {
    const ms = Date.parse(value)
    return Number.isNaN(ms) ? null : ms
  }
  return null
}

export function secBetween(startMs: number | null, endMs: number | null): number | null {
  if (startMs === null || endMs === null) return null
  return Math.max(0, Math.round((endMs - startMs) / 1000))
}
