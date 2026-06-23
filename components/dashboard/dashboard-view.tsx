"use client"

import Link from "next/link"
import type { ElementType } from "react"
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  Clock4,
  Cpu,
  Gauge,
  Globe2,
  Headphones,
  MemoryStick,
  PhoneCall,
  Radio,
  ShieldCheck,
  Users,
  Video,
  WalletCards,
} from "lucide-react"
import { StatsCard } from "@/components/dashboard/stats-card"
import { SeriesChart } from "@/components/dashboard/series-chart"
import { StatusBadge } from "@/components/dashboard/status-badge"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/lib/i18n"
import { useRooms } from "@/hooks/useRooms"
import { useConfig } from "@/hooks/useConfig"
import { useMetrics } from "@/hooks/useMetrics"
import { formatDuration } from "@/lib/utils"
import { ArrowRight } from "lucide-react"

function formatBytes(bytes: number | null): string {
  if (bytes === null) return "n/a"
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`
  return `${Math.round(bytes / 1e6)} MB`
}

function formatUptime(seconds: number | null): string {
  if (seconds === null) return "n/a"
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

function formatPct(value: number): string {
  return `${Math.round(value * 10) / 10}%`
}

function setupState(done: boolean): "Ready" | "Missing" {
  return done ? "Ready" : "Missing"
}

export function DashboardView() {
  const { t } = useI18n()
  const { rooms } = useRooms()
  const { config } = useConfig()
  const { metrics } = useMetrics()

  const live = metrics?.live
  const host = metrics?.host
  const promOff = host ? !host.prometheusConfigured : false
  const hostHint = promOff ? "set LIVEKIT_PROMETHEUS_URL" : undefined
  const hostVal = (v: number | null | undefined, fmt: (n: number) => string) =>
    promOff || v === null || v === undefined ? "n/a" : fmt(v)

  const region = metrics?.region ?? config?.region ?? "auto"
  const nodes = host?.nodes ?? null
  const nodeLabel = nodes ? `${nodes} node${nodes === 1 ? "" : "s"} - ${region}` : region
  const isLive = Boolean(metrics?.updatedAt && Date.now() - metrics.updatedAt < 60_000)
  const callHealth = (metrics?.logs.error1h ?? 0) > 0
    ? "Needs attention"
    : isLive
      ? "Operational"
      : "Waiting for data"
  const answerFlow = metrics?.calls.leaves1h || metrics?.calls.joins1h
    ? formatPct(((metrics?.calls.leaves1h ?? 0) / Math.max(1, metrics?.calls.joins1h ?? 0)) * 100)
    : "n/a"
  const setupItems = [
    { label: "LiveKit server", value: setupState(Boolean(config?.url)), done: Boolean(config?.url) },
    { label: "Browser signaling", value: config?.clientSignalPath === "v0" ? "Legacy" : setupState(Boolean(config?.clientUrl)), done: Boolean(config?.clientUrl) },
    { label: "API credentials", value: setupState(Boolean(config?.hasApiKey)), done: Boolean(config?.hasApiKey) },
    { label: "SIP trunks", value: `${metrics?.sip.inbound ?? 0}/${metrics?.sip.outbound ?? 0}`, done: Boolean((metrics?.sip.inbound ?? 0) + (metrics?.sip.outbound ?? 0)) },
    { label: "Dispatch rules", value: String(metrics?.sip.rules ?? 0), done: Boolean(metrics?.sip.rules) },
    { label: "Prometheus", value: host?.prometheusConfigured ? "Ready" : "Optional", done: Boolean(host?.prometheusConfigured) },
  ]

  // Compute simple trend vs the first point in the visible window
  function pctTrend(xs?: { t: number; value: number }[] | null): number | undefined {
    const arr = xs ?? []
    if (!arr.length) return undefined
    const first = arr[0]?.value ?? 0
    const last = arr[arr.length - 1]?.value ?? 0
    if (first <= 0) return last > 0 ? 100 : 0
    return ((last - first) / first) * 100
  }

  const participantsTrend = pctTrend(metrics?.charts.participants)
  const cpuTrend = promOff ? undefined : pctTrend(metrics?.charts.cpu)
  const memTrend = promOff ? undefined : pctTrend(metrics?.charts.mem)

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-balance">{t("dashboard.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t("dashboard.subtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge variant={isLive ? "live" : "idle"} pulse={isLive}>
            {isLive ? t("common.live") : t("common.offline")}
          </StatusBadge>
          <span className="text-xs text-muted-foreground font-mono">{nodeLabel}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.15fr)_minmax(360px,0.85fr)] gap-4">
        <div className="rounded-2xl bg-card ring-1 ring-border p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-semibold">Operations Summary</h2>
              <p className="text-xs text-muted-foreground mt-1">Business view for call-center owners and floor managers</p>
            </div>
            <StatusBadge variant={callHealth === "Needs attention" ? "ending" : isLive ? "live" : "idle"} pulse={isLive}>
              {callHealth}
            </StatusBadge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <CompactStat icon={Headphones} label="Live calls" value={metrics?.calls.active ?? 0} hint={`${live?.participants ?? 0} connected participants`} />
            <CompactStat icon={PhoneCall} label="Finished (1h)" value={metrics?.calls.finished ?? 0} hint={`${answerFlow} join to leave flow`} />
            <CompactStat icon={Clock4} label="Avg handle time" value={formatDuration(metrics?.calls.avgDurationSec ?? 0)} hint="completed calls" />
            <CompactStat icon={WalletCards} label="Recordings" value={live?.recordings ?? 0} hint="active egress sessions" />
          </div>
          <div className="mt-5 grid grid-cols-1 lg:grid-cols-3 gap-3">
            <SignalTile label="Customer load" value={`${live?.activeRooms ?? 0} active rooms`} detail={`${live?.participants ?? 0} people connected now`} tone={(live?.participants ?? 0) > 0 ? "good" : "neutral"} />
            <SignalTile label="Issue pressure" value={`${metrics?.logs.error1h ?? 0} errors`} detail={`${metrics?.logs.warn1h ?? 0} warnings in the last hour`} tone={(metrics?.logs.error1h ?? 0) > 0 ? "bad" : (metrics?.logs.warn1h ?? 0) > 0 ? "warn" : "good"} />
            <SignalTile label="SIP readiness" value={`${metrics?.sip.inbound ?? 0} in / ${metrics?.sip.outbound ?? 0} out`} detail={`${metrics?.sip.rules ?? 0} dispatch rules`} tone={(metrics?.sip.inbound ?? 0) || (metrics?.sip.outbound ?? 0) ? "good" : "warn"} />
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button asChild size="sm"><Link href="/dialer"><PhoneCall className="size-4" /> Dialer</Link></Button>
            <Button asChild size="sm" variant="outline"><Link href="/calls"><Headphones className="size-4" /> Call CRM</Link></Button>
            <Button asChild size="sm" variant="outline"><Link href="/customers"><Users className="size-4" /> Customers</Link></Button>
            <Button asChild size="sm" variant="outline"><Link href="/monitoring"><Gauge className="size-4" /> Monitoring</Link></Button>
          </div>
        </div>

        <div className="rounded-2xl bg-card ring-1 ring-border p-5">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-semibold">Technical Readiness</h2>
              <p className="text-xs text-muted-foreground mt-1">Setup and infrastructure checks for operators</p>
            </div>
            <ShieldCheck className="size-5 text-primary" />
          </div>
          <div className="space-y-2">
            {setupItems.map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-3 rounded-xl bg-accent/35 ring-1 ring-border px-3 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  {item.done ? <CheckCircle2 className="size-4 text-success shrink-0" /> : <AlertTriangle className="size-4 text-warning shrink-0" />}
                  <span className="text-sm font-medium truncate">{item.label}</span>
                </div>
                <span className="text-xs text-muted-foreground font-mono shrink-0">{item.value}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <SignalTile label="CPU" value={hostVal(host?.cpu, (n) => `${n.toFixed(1)}%`)} detail={hostHint ?? "process metric"} tone={(host?.cpu ?? 0) > 80 ? "bad" : "neutral"} />
            <SignalTile label="Memory" value={hostVal(host?.memBytes, formatBytes)} detail={hostHint ?? "resident memory"} tone="neutral" />
          </div>
        </div>
      </div>

      {/* KPI grid — all values are real; host metrics show n/a until the
          LiveKit Prometheus endpoint is wired via LIVEKIT_PROMETHEUS_URL. */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard label={t("dashboard.activeRooms")} value={live?.activeRooms ?? 0} icon={Radio} accent="primary" />
        <StatsCard label={t("dashboard.participants")} value={live?.participants ?? 0} trend={participantsTrend} icon={Users} accent="blue" />
        <StatsCard label="Publishers" value={live?.publishers ?? 0} icon={Video} accent="primary" />
        <StatsCard label="Recordings" value={live?.recordings ?? 0} icon={CircleDot} accent="amber" />
        <StatsCard label={t("dashboard.cpu")} value={hostVal(host?.cpu, (n) => `${n.toFixed(1)}%`)} trend={cpuTrend} icon={Cpu} accent="primary" hint={hostHint} />
        <StatsCard label={t("dashboard.ram")} value={hostVal(host?.memBytes, formatBytes)} trend={memTrend} icon={MemoryStick} accent="blue" hint={promOff ? hostHint : "resident memory"} />
        <StatsCard label={t("dashboard.uptime")} value={hostVal(host?.uptimeSeconds, (n) => formatUptime(n))} icon={Clock4} accent="default" hint={promOff ? hostHint : "since last restart"} />
        <StatsCard label="Goroutines" value={hostVal(host?.goroutines, (n) => String(Math.round(n)))} icon={Activity} accent="amber" hint={hostHint} />
        <StatsCard label="SIP Trunks" value={`${metrics?.sip.inbound ?? 0}/${metrics?.sip.outbound ?? 0}`} hint="inbound/outbound" accent="default" />
        <StatsCard label="Dispatch Rules" value={metrics?.sip.rules ?? 0} accent="default" />
        <StatsCard label="Errors (1h)" value={metrics?.logs.error1h ?? 0} accent="rose" />
        <StatsCard label="Warnings (1h)" value={metrics?.logs.warn1h ?? 0} accent="amber" />
      </div>

      {/* Charts — real history from the local metrics store */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SeriesChart
          title={t("dashboard.participantsChart")}
          description="Realtime peers across all rooms"
          data={metrics?.charts.participants ?? []}
          label="Participants"
          className="lg:col-span-2"
          height={260}
          emptyHint="Collecting data…"
        />
        <SeriesChart
          title={t("dashboard.cpu")}
          description="LiveKit process"
          data={metrics?.charts.cpu ?? []}
          label="CPU %"
          unit="%"
          color="var(--chart-2)"
          height={260}
          emptyHint={promOff ? "Set LIVEKIT_PROMETHEUS_URL" : "Collecting data…"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SeriesChart
          title="Memory"
          description="LiveKit process RSS"
          data={(metrics?.charts.mem ?? []).map((p) => ({ t: p.t, value: p.value / 1e6 }))}
          label="Memory (MB)"
          height={220}
          emptyHint={promOff ? "Set LIVEKIT_PROMETHEUS_URL" : "Collecting data…"}
        />
        <SeriesChart
          title="Active Rooms"
          description="Live calls"
          data={metrics?.charts.roomsActive ?? []}
          label="Rooms"
          height={220}
          emptyHint="Collecting data…"
        />
        <SeriesChart
          title="Packet Drops"
          description="Packets/sec"
          data={metrics?.charts.pktDrop ?? []}
          label="Drops (pps)"
          color="var(--chart-3)"
          height={220}
          emptyHint={promOff ? "Set LIVEKIT_PROMETHEUS_URL" : "Collecting data…"}
        />
      
        {/* LiveKit configuration */}
        <div className="rounded-2xl bg-card ring-1 ring-border p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold">{t("dashboard.nodeHealth")}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">LiveKit configuration</p>
            </div>
            <Link href="/settings" className="text-xs text-primary hover:underline">
              {t("common.viewAll")}
            </Link>
          </div>
          <div className="space-y-2 text-sm text-muted-foreground">
            <div className="rounded-xl bg-accent/40 ring-1 ring-border p-4">
              <div className="font-semibold">Server URL</div>
              <div className="text-xs">{config?.url ?? "Not configured"}</div>
            </div>
            <div className="rounded-xl bg-accent/40 ring-1 ring-border p-4">
              <div className="font-semibold">Browser signaling URL</div>
              <div className="text-xs">{config?.clientUrl ?? "Not configured"} · {config?.clientSignalPath ?? "auto"}</div>
            </div>
            <div className="rounded-xl bg-accent/40 ring-1 ring-border p-4">
              <div className="font-semibold">API Key</div>
              <div className="text-xs">{config?.hasApiKey ? "Configured" : "Missing"}</div>
            </div>
            <div className="rounded-xl bg-accent/40 ring-1 ring-border p-4">
              <div className="font-semibold">Metrics source</div>
              <div className="text-xs">{host?.prometheusConfigured ? "LiveKit /metrics" : "Not configured"}</div>
            </div>
            {host?.fds != null && (
              <div className="rounded-xl bg-accent/40 ring-1 ring-border p-4">
                <div className="font-semibold">Open FDs</div>
                <div className="text-xs">{Math.round(host.fds)}</div>
              </div>
            )}
          </div>
        </div>

        {/* Recent activity */}
        <div className="rounded-2xl bg-card ring-1 ring-border p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold">{t("dashboard.activity")}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Recent room events</p>
            </div>
            <Button asChild variant="ghost" size="sm" className="gap-1 text-xs">
              <Link href="/rooms">
                {t("common.viewAll")} <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>
          <ul className="space-y-1.5">
            {rooms.length === 0 && (
              <li className="text-xs text-muted-foreground px-3 py-2">No active rooms</li>
            )}
            {rooms.map((r) => (
              <li key={r.id} className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-accent/60 transition">
                <div className="size-7 rounded-lg bg-primary/10 ring-1 ring-primary/20 grid place-items-center">
                  <Globe2 className="size-3.5 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{r.name}</div>
                  <div className="text-[11px] text-muted-foreground font-mono">
                    {r.region} • {r.participants} peers • {formatDuration(r.durationSeconds)}
                  </div>
                </div>
                <StatusBadge variant={r.status === "live" ? "live" : r.status === "ending" ? "ending" : "idle"} pulse={r.status === "live"}>
                  {r.status}
                </StatusBadge>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SeriesChart
          title="Network In"
          description="Bytes/sec"
          data={(metrics?.charts.netRx ?? []).map((p) => ({ t: p.t, value: Math.round(p.value) }))}
          label="Rx (B/s)"
          color="var(--chart-4)"
          height={220}
          emptyHint={promOff ? "Set LIVEKIT_PROMETHEUS_URL" : "Collecting data…"}
        />
        <SeriesChart
          title="Network Out"
          description="Bytes/sec"
          data={(metrics?.charts.netTx ?? []).map((p) => ({ t: p.t, value: Math.round(p.value) }))}
          label="Tx (B/s)"
          color="var(--chart-5)"
          height={220}
          emptyHint={promOff ? "Set LIVEKIT_PROMETHEUS_URL" : "Collecting data…"}
        />
      </div>
    </div>
  )
}

function CompactStat({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: ElementType
  label: string
  value: string | number
  hint: string
}) {
  return (
    <div className="rounded-xl bg-accent/35 ring-1 ring-border p-4 min-h-[112px]">
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs font-medium text-muted-foreground">{label}</div>
        <div className="size-8 rounded-lg bg-primary/10 ring-1 ring-primary/20 grid place-items-center">
          <Icon className="size-4 text-primary" />
        </div>
      </div>
      <div className="mt-3 text-2xl font-semibold tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{hint}</div>
    </div>
  )
}

function SignalTile({
  label,
  value,
  detail,
  tone,
}: {
  label: string
  value: string
  detail: string
  tone: "good" | "warn" | "bad" | "neutral"
}) {
  return (
    <div className="rounded-xl bg-accent/30 ring-1 ring-border p-3 min-h-[86px]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">{label}</span>
        <span
          className={
            tone === "good"
              ? "size-2 rounded-full bg-success"
              : tone === "warn"
                ? "size-2 rounded-full bg-warning"
                : tone === "bad"
                  ? "size-2 rounded-full bg-destructive"
                  : "size-2 rounded-full bg-muted-foreground"
          }
        />
      </div>
      <div className="mt-2 text-sm font-semibold truncate">{value}</div>
      <div className="mt-1 text-[11px] text-muted-foreground truncate">{detail}</div>
    </div>
  )
}
