"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { PhoneIncoming, PhoneOutgoing, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { useI18n } from "@/lib/i18n"
import { COUNT_FORMATTER } from "../calls.constants"

interface VolumePoint {
  t: number
  inbound: number
  outbound: number
  total: number
}

type Range = "24h" | "7d" | "30d"

const RANGES: Record<Range, { hours: number; bucket: "hour" | "day" }> = {
  "24h": { hours: 24, bucket: "hour" },
  "7d": { hours: 24 * 7, bucket: "hour" },
  "30d": { hours: 24 * 30, bucket: "day" },
}

export function CallVolumeChart() {
  const { t } = useI18n()
  const [range, setRange] = useState<Range>("7d")
  const [points, setPoints] = useState<VolumePoint[]>([])
  const [bucketSec, setBucketSec] = useState(3600)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchSeries = useCallback(async () => {
    setLoading(true)
    try {
      const { hours, bucket } = RANGES[range]
      const from = Math.floor(Date.now() / 1000) - hours * 3600
      const res = await fetch(`/api/calls/analytics?from=${from}&bucket=${bucket}`)
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setPoints((data.points ?? []) as VolumePoint[])
        setBucketSec(data.bucketSec ?? 3600)
        setError(null)
      } else {
        setPoints([])
        setError(data.error || `HTTP ${res.status}`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("calls.error.fetch"))
    } finally {
      setLoading(false)
    }
  }, [range, t])

  useEffect(() => { fetchSeries() }, [fetchSeries])

  const hourly = bucketSec < 86_400
  const rows = useMemo(
    () =>
      points.map((p) => ({
        ...p,
        label: hourly
          ? new Date(p.t).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit" })
          : new Date(p.t).toLocaleDateString([], { month: "short", day: "numeric" }),
      })),
    [points, hourly],
  )

  const summary = useMemo(() => {
    let inbound = 0
    let outbound = 0
    let peak = 0
    for (const p of points) {
      inbound += p.inbound
      outbound += p.outbound
      if (p.total > peak) peak = p.total
    }
    return { inbound, outbound, total: inbound + outbound, peak }
  }, [points])

  const config: ChartConfig = {
    inbound: { label: t("calls.metric.inbound"), color: "var(--chart-2)" },
    outbound: { label: t("calls.metric.outbound"), color: "var(--chart-1)" },
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <SummaryTile label={t("calls.analytics.totalInWindow")} value={COUNT_FORMATTER.format(summary.total)} />
        <SummaryTile icon={PhoneIncoming} label={t("calls.metric.inbound")} value={COUNT_FORMATTER.format(summary.inbound)} />
        <SummaryTile icon={PhoneOutgoing} label={t("calls.metric.outbound")} value={COUNT_FORMATTER.format(summary.outbound)} />
        <SummaryTile label={t("calls.analytics.peak")} value={COUNT_FORMATTER.format(summary.peak)} detail={hourly ? t("calls.analytics.perHour") : t("calls.analytics.perDay")} />
      </div>

      <div className="rounded-xl bg-card ring-1 ring-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold">{t("calls.analytics.title")}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{t("calls.analytics.description")}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg bg-muted p-0.5">
              {(Object.keys(RANGES) as Range[]).map((r) => (
                <button
                  key={r}
                  onClick={() => setRange(r)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition ${range === r ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {t(`calls.analytics.range.${r}`)}
                </button>
              ))}
            </div>
            <Button variant="outline" size="icon" onClick={fetchSeries} title={t("common.refresh")}>
              <RefreshCw className="size-4" />
            </Button>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive mb-3">{error}</div>
        )}

        {loading && rows.length === 0 ? (
          <div className="grid place-items-center h-[280px] text-xs text-muted-foreground">{t("calls.analytics.loading")}</div>
        ) : rows.length === 0 ? (
          <div className="grid place-items-center h-[280px] text-xs text-muted-foreground">{t("calls.analytics.empty")}</div>
        ) : (
          <ChartContainer config={config} className="!aspect-auto w-full" style={{ height: 280 }}>
            <AreaChart data={rows} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="grad-inbound" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="grad-outbound" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} minTickGap={40} />
              <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} width={36} allowDecimals={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Area type="monotone" dataKey="inbound" stackId="vol" stroke="var(--chart-2)" strokeWidth={2} fill="url(#grad-inbound)" />
              <Area type="monotone" dataKey="outbound" stackId="vol" stroke="var(--chart-1)" strokeWidth={2} fill="url(#grad-outbound)" />
            </AreaChart>
          </ChartContainer>
        )}
      </div>
    </div>
  )
}

function SummaryTile({ icon: Icon, label, value, detail }: { icon?: React.ComponentType<{ className?: string }>; label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-xl bg-card ring-1 ring-border p-4">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {Icon && <Icon className="size-3.5" />}
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {detail && <div className="text-[11px] text-muted-foreground mt-0.5">{detail}</div>}
    </div>
  )
}
