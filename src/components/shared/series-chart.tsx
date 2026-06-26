"use client"

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { cn } from "@/lib/utils"
import { useI18n } from "@/lib/i18n"
import type { SeriesPoint } from "@/lib/metrics"

export interface SeriesChartProps {
  title?: string
  description?: string
  data: SeriesPoint[]
  label: string
  unit?: string
  color?: string
  height?: number
  emptyHint?: string
  className?: string
}

/**
 * Renders a single real metric time-series from the local store. Shows an
 * empty state when there's no data yet (or the source isn't configured).
 */
export function SeriesChart({
  title,
  description,
  data,
  label,
  unit = "",
  color = "var(--chart-1)",
  height = 220,
  emptyHint,
  className,
}: SeriesChartProps) {
  const { t } = useI18n()
  const hint = emptyHint ?? t("dashboard.chart.noData")
  const config: ChartConfig = { value: { label, color } }
  const rows = data.map((p) => ({
    t: p.t,
    label: new Date(p.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    value: Math.round(p.value * 10) / 10,
  }))
  const gradId = `grad-${label.replace(/\W+/g, "")}`

  return (
    <div className={cn("rounded-2xl bg-card ring-1 ring-border p-5", className)}>
      {(title || description) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h3 className="text-sm font-semibold tracking-tight">{title}</h3>}
            {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
          </div>
          {rows.length > 0 && (
            <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-success bg-success/10 ring-1 ring-success/20 px-2 py-0.5 rounded-full">
              <span className="size-1.5 rounded-full bg-success animate-pulse-dot" />
              {t("common.live")}
            </span>
          )}
        </div>
      )}
      {rows.length === 0 ? (
        <div className="grid place-items-center text-xs text-muted-foreground" style={{ height }}>
          {hint}
        </div>
      ) : (
        <ChartContainer config={config} className="!aspect-auto w-full" style={{ height }}>
          <AreaChart data={rows} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.5} />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} minTickGap={40} />
            <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} width={36} unit={unit} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill={`url(#${gradId})`} />
          </AreaChart>
        </ChartContainer>
      )}
    </div>
  )
}
