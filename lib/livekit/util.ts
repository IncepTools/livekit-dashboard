/** Generic value coercion helpers shared across the LiveKit call handlers. */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

export function str(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim()
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return null
}

export function dateValue(value: unknown): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value
  if (typeof value === "string" && value.trim()) {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

export function earliestDate(a: Date | null, b: Date): Date {
  return a && a.getTime() <= b.getTime() ? a : b
}

export function callIdOf(call: Record<string, unknown> | null): string | null {
  const id = call?.id
  return id === undefined || id === null ? null : String(id)
}
