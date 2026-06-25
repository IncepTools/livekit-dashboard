export const levelStyles: Record<string, string> = {
  info: "text-chart-2 bg-chart-2/10 ring-chart-2/20",
  warn: "text-warning bg-warning/10 ring-warning/20",
  error: "text-destructive bg-destructive/10 ring-destructive/20",
}

export const LEVEL_OPTIONS = ["info", "warn", "error"] as const

export const PAGE_SIZE_OPTIONS = [25, 50, 100, 200] as const
