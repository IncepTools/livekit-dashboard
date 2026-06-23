import type { SeriesPoint } from "./dashboard.types"

export function formatBytes(bytes: number | null): string {
  if (bytes === null) return "n/a"
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`
  return `${Math.round(bytes / 1e6)} MB`
}

export function formatUptime(seconds: number | null): string {
  if (seconds === null) return "n/a"
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

export function formatPct(value: number): string {
  return `${Math.round(value * 10) / 10}%`
}

// Compute simple trend vs the first point in the visible window.
export function pctTrend(xs?: SeriesPoint[] | null): number | undefined {
  const arr = xs ?? []
  if (!arr.length) return undefined
  const first = arr[0]?.value ?? 0
  const last = arr[arr.length - 1]?.value ?? 0
  if (first <= 0) return last > 0 ? 100 : 0
  return ((last - first) / first) * 100
}
