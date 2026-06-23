"use client"

import Link from "next/link"
import {
  Activity,
  AlertTriangle,
  ArrowRight,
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
import { StatsCard } from "@/components/shared/stats-card"
import { StatusBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/lib/i18n"
import { useRooms } from "@/hooks/useRooms"
import { useConfig } from "@/hooks/useConfig"
import { formatDuration } from "@/lib/utils"
import { useMetrics } from "../dashboard.hooks"
import { LIVE_THRESHOLD_MS } from "../dashboard.constants"
import { formatBytes, formatUptime, formatPct, pctTrend } from "../dashboard.utils"
import { SeriesChart } from "./series-chart"
import { CompactStat } from "./compact-stat"
import { SignalTile } from "./signal-tile"

export function DashboardView() {
  const { t } = useI18n()
  const { rooms } = useRooms()
  const { config } = useConfig()
  const { metrics } = useMetrics()

  const live = metrics?.live
  const host = metrics?.host
  const promOff = host ? !host.prometheusConfigured : false
  const hostHint = promOff ? t("dashboard.tech.prometheusHint") : undefined
  const hostVal = (v: number | null | undefined, fmt: (n: number) => string) =>
    promOff || v === null || v === undefined ? "n/a" : fmt(v)

  const setupState = (done: boolean) => (done ? t("dashboard.tech.ready") : t("dashboard.tech.missing"))

  const region = metrics?.region ?? config?.region ?? "auto"
  const nodes = host?.nodes ?? null
  const nodeLabel = nodes ? `${nodes} node${nodes === 1 ? "" : "s"} - ${region}` : region
  const isLive = Boolean(metrics?.updatedAt && Date.now() - metrics.updatedAt < LIVE_THRESHOLD_MS)
  const callHealth = (metrics?.logs.error1h ?? 0) > 0
    ? t("dashboard.ops.health.needsAttention")
    : isLive
      ? t("dashboard.ops.health.operational")
      : t("dashboard.ops.health.waiting")
  const answerFlow = metrics?.calls.leaves1h || metrics?.calls.joins1h
    ? formatPct(((metrics?.calls.leaves1h ?? 0) / Math.max(1, metrics?.calls.joins1h ?? 0)) * 100)
    : "n/a"
  const setupItems = [
    { label: t("dashboard.tech.livekitServer"), value: setupState(Boolean(config?.url)), done: Boolean(config?.url) },
    { label: t("dashboard.tech.browserSignaling"), value: config?.clientSignalPath === "v0" ? t("dashboard.tech.legacy") : setupState(Boolean(config?.clientUrl)), done: Boolean(config?.clientUrl) },
    { label: t("dashboard.tech.apiCredentials"), value: setupState(Boolean(config?.hasApiKey)), done: Boolean(config?.hasApiKey) },
    { label: t("dashboard.tech.sipTrunks"), value: `${metrics?.sip.inbound ?? 0}/${metrics?.sip.outbound ?? 0}`, done: Boolean((metrics?.sip.inbound ?? 0) + (metrics?.sip.outbound ?? 0)) },
    { label: t("dashboard.tech.dispatchRules"), value: String(metrics?.sip.rules ?? 0), done: Boolean(metrics?.sip.rules) },
    { label: t("dashboard.tech.prometheus"), value: host?.prometheusConfigured ? t("dashboard.tech.ready") : t("dashboard.tech.optional"), done: Boolean(host?.prometheusConfigured) },
  ]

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
              <h2 className="text-base font-semibold">{t("dashboard.ops.title")}</h2>
              <p className="text-xs text-muted-foreground mt-1">{t("dashboard.ops.subtitle")}</p>
            </div>
            <StatusBadge variant={callHealth === t("dashboard.ops.health.needsAttention") ? "ending" : isLive ? "live" : "idle"} pulse={isLive}>
              {callHealth}
            </StatusBadge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <CompactStat icon={Headphones} label={t("dashboard.ops.liveCalls")} value={metrics?.calls.active ?? 0} hint={`${live?.participants ?? 0} ${t("dashboard.ops.liveCallsHint")}`} />
            <CompactStat icon={PhoneCall} label={t("dashboard.ops.finished")} value={metrics?.calls.finished ?? 0} hint={`${answerFlow} ${t("dashboard.ops.finishedHint")}`} />
            <CompactStat icon={Clock4} label={t("dashboard.ops.avgHandleTime")} value={formatDuration(metrics?.calls.avgDurationSec ?? 0)} hint={t("dashboard.ops.avgHandleTimeHint")} />
            <CompactStat icon={WalletCards} label={t("dashboard.ops.recordings")} value={live?.recordings ?? 0} hint={t("dashboard.ops.recordingsHint")} />
          </div>
          <div className="mt-5 grid grid-cols-1 lg:grid-cols-3 gap-3">
            <SignalTile label={t("dashboard.ops.customerLoad")} value={`${live?.activeRooms ?? 0} ${t("dashboard.ops.customerLoadValue")}`} detail={`${live?.participants ?? 0} ${t("dashboard.ops.customerLoadDetail")}`} tone={(live?.participants ?? 0) > 0 ? "good" : "neutral"} />
            <SignalTile label={t("dashboard.ops.issuePressure")} value={`${metrics?.logs.error1h ?? 0} ${t("dashboard.ops.issuePressureValue")}`} detail={`${metrics?.logs.warn1h ?? 0} ${t("dashboard.ops.issuePressureDetail")}`} tone={(metrics?.logs.error1h ?? 0) > 0 ? "bad" : (metrics?.logs.warn1h ?? 0) > 0 ? "warn" : "good"} />
            <SignalTile label={t("dashboard.ops.sipReadiness")} value={`${metrics?.sip.inbound ?? 0} ${t("dashboard.ops.sipReadinessIn")} / ${metrics?.sip.outbound ?? 0} ${t("dashboard.ops.sipReadinessOut")}`} detail={`${metrics?.sip.rules ?? 0} ${t("dashboard.ops.sipReadinessDetail")}`} tone={(metrics?.sip.inbound ?? 0) || (metrics?.sip.outbound ?? 0) ? "good" : "warn"} />
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button asChild size="sm"><Link href="/dialer"><PhoneCall className="size-4" /> {t("dashboard.nav.dialer")}</Link></Button>
            <Button asChild size="sm" variant="outline"><Link href="/calls"><Headphones className="size-4" /> {t("dashboard.nav.callCrm")}</Link></Button>
            <Button asChild size="sm" variant="outline"><Link href="/customers"><Users className="size-4" /> {t("dashboard.nav.customers")}</Link></Button>
            <Button asChild size="sm" variant="outline"><Link href="/monitoring"><Gauge className="size-4" /> {t("dashboard.nav.monitoring")}</Link></Button>
          </div>
        </div>

        <div className="rounded-2xl bg-card ring-1 ring-border p-5">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-semibold">{t("dashboard.tech.title")}</h2>
              <p className="text-xs text-muted-foreground mt-1">{t("dashboard.tech.subtitle")}</p>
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
            <SignalTile label={t("dashboard.tech.cpu")} value={hostVal(host?.cpu, (n) => `${n.toFixed(1)}%`)} detail={hostHint ?? t("dashboard.tech.cpuDetail")} tone={(host?.cpu ?? 0) > 80 ? "bad" : "neutral"} />
            <SignalTile label={t("dashboard.tech.memory")} value={hostVal(host?.memBytes, formatBytes)} detail={hostHint ?? t("dashboard.tech.memoryDetail")} tone="neutral" />
          </div>
        </div>
      </div>

      {/* KPI grid — all values are real; host metrics show n/a until the
          LiveKit Prometheus endpoint is wired via LIVEKIT_PROMETHEUS_URL. */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard label={t("dashboard.activeRooms")} value={live?.activeRooms ?? 0} icon={Radio} accent="primary" />
        <StatsCard label={t("dashboard.participants")} value={live?.participants ?? 0} trend={participantsTrend} icon={Users} accent="blue" />
        <StatsCard label={t("dashboard.kpi.publishers")} value={live?.publishers ?? 0} icon={Video} accent="primary" />
        <StatsCard label={t("dashboard.kpi.recordings")} value={live?.recordings ?? 0} icon={CircleDot} accent="amber" />
        <StatsCard label={t("dashboard.cpu")} value={hostVal(host?.cpu, (n) => `${n.toFixed(1)}%`)} trend={cpuTrend} icon={Cpu} accent="primary" hint={hostHint} />
        <StatsCard label={t("dashboard.ram")} value={hostVal(host?.memBytes, formatBytes)} trend={memTrend} icon={MemoryStick} accent="blue" hint={promOff ? hostHint : t("dashboard.kpi.residentMemory")} />
        <StatsCard label={t("dashboard.uptime")} value={hostVal(host?.uptimeSeconds, (n) => formatUptime(n))} icon={Clock4} accent="default" hint={promOff ? hostHint : t("dashboard.kpi.sinceRestart")} />
        <StatsCard label={t("dashboard.kpi.goroutines")} value={hostVal(host?.goroutines, (n) => String(Math.round(n)))} icon={Activity} accent="amber" hint={hostHint} />
        <StatsCard label={t("dashboard.kpi.sipTrunks")} value={`${metrics?.sip.inbound ?? 0}/${metrics?.sip.outbound ?? 0}`} hint={t("dashboard.kpi.sipTrunksHint")} accent="default" />
        <StatsCard label={t("dashboard.kpi.dispatchRules")} value={metrics?.sip.rules ?? 0} accent="default" />
        <StatsCard label={t("dashboard.kpi.errors1h")} value={metrics?.logs.error1h ?? 0} accent="rose" />
        <StatsCard label={t("dashboard.kpi.warnings1h")} value={metrics?.logs.warn1h ?? 0} accent="amber" />
      </div>

      {/* Charts — real history from the local metrics store */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SeriesChart
          title={t("dashboard.participantsChart")}
          description={t("dashboard.chart.participantsDesc")}
          data={metrics?.charts.participants ?? []}
          label={t("dashboard.chart.participantsLabel")}
          className="lg:col-span-2"
          height={260}
          emptyHint={t("dashboard.chart.collecting")}
        />
        <SeriesChart
          title={t("dashboard.cpu")}
          description={t("dashboard.chart.cpuDesc")}
          data={metrics?.charts.cpu ?? []}
          label={t("dashboard.chart.cpuLabel")}
          unit="%"
          color="var(--chart-2)"
          height={260}
          emptyHint={promOff ? t("dashboard.chart.setPrometheus") : t("dashboard.chart.collecting")}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SeriesChart
          title={t("dashboard.chart.memoryTitle")}
          description={t("dashboard.chart.memoryDesc")}
          data={(metrics?.charts.mem ?? []).map((p) => ({ t: p.t, value: p.value / 1e6 }))}
          label={t("dashboard.chart.memoryLabel")}
          height={220}
          emptyHint={promOff ? t("dashboard.chart.setPrometheus") : t("dashboard.chart.collecting")}
        />
        <SeriesChart
          title={t("dashboard.chart.roomsTitle")}
          description={t("dashboard.chart.roomsDesc")}
          data={metrics?.charts.roomsActive ?? []}
          label={t("dashboard.chart.roomsLabel")}
          height={220}
          emptyHint={t("dashboard.chart.collecting")}
        />
        <SeriesChart
          title={t("dashboard.chart.pktDropTitle")}
          description={t("dashboard.chart.pktDropDesc")}
          data={metrics?.charts.pktDrop ?? []}
          label={t("dashboard.chart.pktDropLabel")}
          color="var(--chart-3)"
          height={220}
          emptyHint={promOff ? t("dashboard.chart.setPrometheus") : t("dashboard.chart.collecting")}
        />

        {/* LiveKit configuration */}
        <div className="rounded-2xl bg-card ring-1 ring-border p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold">{t("dashboard.nodeHealth")}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{t("dashboard.config.title")}</p>
            </div>
            <Link href="/settings" className="text-xs text-primary hover:underline">
              {t("common.viewAll")}
            </Link>
          </div>
          <div className="space-y-2 text-sm text-muted-foreground">
            <div className="rounded-xl bg-accent/40 ring-1 ring-border p-4">
              <div className="font-semibold">{t("dashboard.config.serverUrl")}</div>
              <div className="text-xs">{config?.url ?? t("dashboard.config.notConfigured")}</div>
            </div>
            <div className="rounded-xl bg-accent/40 ring-1 ring-border p-4">
              <div className="font-semibold">{t("dashboard.config.browserSignalingUrl")}</div>
              <div className="text-xs">{config?.clientUrl ?? t("dashboard.config.notConfigured")} · {config?.clientSignalPath ?? "auto"}</div>
            </div>
            <div className="rounded-xl bg-accent/40 ring-1 ring-border p-4">
              <div className="font-semibold">{t("dashboard.config.apiKey")}</div>
              <div className="text-xs">{config?.hasApiKey ? t("dashboard.config.configured") : t("dashboard.config.missing")}</div>
            </div>
            <div className="rounded-xl bg-accent/40 ring-1 ring-border p-4">
              <div className="font-semibold">{t("dashboard.config.metricsSource")}</div>
              <div className="text-xs">{host?.prometheusConfigured ? t("dashboard.config.metricsSourceValue") : t("dashboard.config.notConfigured")}</div>
            </div>
            {host?.fds != null && (
              <div className="rounded-xl bg-accent/40 ring-1 ring-border p-4">
                <div className="font-semibold">{t("dashboard.config.openFds")}</div>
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
              <p className="text-xs text-muted-foreground mt-0.5">{t("dashboard.activity.subtitle")}</p>
            </div>
            <Button asChild variant="ghost" size="sm" className="gap-1 text-xs">
              <Link href="/rooms">
                {t("common.viewAll")} <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>
          <ul className="space-y-1.5">
            {rooms.length === 0 && (
              <li className="text-xs text-muted-foreground px-3 py-2">{t("dashboard.activity.empty")}</li>
            )}
            {rooms.map((r) => (
              <li key={r.id} className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-accent/60 transition">
                <div className="size-7 rounded-lg bg-primary/10 ring-1 ring-primary/20 grid place-items-center">
                  <Globe2 className="size-3.5 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{r.name}</div>
                  <div className="text-[11px] text-muted-foreground font-mono">
                    {r.region} • {r.participants} {t("dashboard.activity.peers")} • {formatDuration(r.durationSeconds)}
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
          title={t("dashboard.chart.netInTitle")}
          description={t("dashboard.chart.netDesc")}
          data={(metrics?.charts.netRx ?? []).map((p) => ({ t: p.t, value: Math.round(p.value) }))}
          label={t("dashboard.chart.netInLabel")}
          color="var(--chart-4)"
          height={220}
          emptyHint={promOff ? t("dashboard.chart.setPrometheus") : t("dashboard.chart.collecting")}
        />
        <SeriesChart
          title={t("dashboard.chart.netOutTitle")}
          description={t("dashboard.chart.netDesc")}
          data={(metrics?.charts.netTx ?? []).map((p) => ({ t: p.t, value: Math.round(p.value) }))}
          label={t("dashboard.chart.netOutLabel")}
          color="var(--chart-5)"
          height={220}
          emptyHint={promOff ? t("dashboard.chart.setPrometheus") : t("dashboard.chart.collecting")}
        />
      </div>
    </div>
  )
}
