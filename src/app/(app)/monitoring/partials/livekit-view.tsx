"use client"

import type { ReactNode } from "react"
import { Activity, Clock4, Cpu, Database, Disc, MemoryStick, Network, PhoneCall, Radio, RefreshCw, Router, Siren, Users } from "lucide-react"
import { StatsCard } from "@/components/shared/stats-card"
import { StatusBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import { useConfig } from "@/hooks/useConfig"
import { useMetrics } from "@/hooks/useMetrics"
import { useMonitoringResource } from "@/hooks/useMonitoringResource"
import { useI18n } from "@/lib/i18n"
import { formatBytes, formatPct, formatUptime, pctTrend } from "@/lib/metrics"
import { cn } from "@/lib/utils"
import type { LivekitSnapshot } from "../monitoring.types"
import { healthLabelKey } from "../monitoring.utils"
import { OverviewDashboard } from "./overview-dashboard"
import { MonitoringState } from "./monitoring-state"

function Section({ title, cols = 4, children }: { title: string; cols?: 2 | 4; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
      <div className={cn("grid gap-4", cols === 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2 lg:grid-cols-4")}>{children}</div>
    </section>
  )
}

export function LivekitView() {
  const { t } = useI18n()
  const { data, loading, error, refetch } = useMonitoringResource<LivekitSnapshot>("/api/monitoring/livekit")
  const { metrics, refetch: refetchMetrics } = useMetrics()
  const { config, refetch: refetchConfig } = useConfig()

  if (!data) return <MonitoringState loading={loading} error={error} />

  const host = metrics?.host
  const live = metrics?.live
  const charts = metrics?.charts
  const cpu = Math.round(data.system.cpu)
  const ram = Math.round(data.system.ram)
  const net = Math.round(data.system.network)
  const statusVariant = data.reliability.health === "attention" ? "ending" : data.reliability.health === "operational" ? "live" : "idle"

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <StatusBadge variant={statusVariant} pulse={data.reliability.health === "operational"}>
          {t(healthLabelKey(data.reliability.health))}
        </StatusBadge>
        <Button variant="outline" size="sm" onClick={() => { refetch(); refetchMetrics(); refetchConfig() }}>
          <RefreshCw className="size-4" /> {t("common.refresh")}
        </Button>
      </div>

      <Section title={t("monitoring.section.realtime")}>
        <StatsCard label={t("monitoring.stats.activeRooms")} value={live ? `${live.activeRooms}/${live.rooms}` : `${data.rooms.active}/${data.rooms.total}`} icon={Radio} accent="primary" hint={t("monitoring.stats.activeRoomsHint")} trend={pctTrend(charts?.roomsActive)} />
        <StatsCard label={t("monitoring.stats.participants")} value={live?.participants ?? data.participants.total} icon={Users} accent="blue" hint={t("monitoring.stats.participantsHint")} trend={pctTrend(charts?.participants)} />
        <StatsCard label={t("monitoring.stats.publishers")} value={live?.publishers ?? data.participants.publishers} icon={Activity} accent="default" hint={`${data.participants.avgPerRoom} ${t("monitoring.technical.avgPerRoomSuffix")}`} />
        <StatsCard label={t("monitoring.stats.recordings")} value={live?.recordings ?? data.recordings.active} icon={Disc} accent="default" hint={t("monitoring.stats.recordingsHint")} />
      </Section>

      <Section title={t("monitoring.section.host")}>
        <StatsCard label={t("monitoring.stats.cpuUsage")} value={host?.cpu === null || host?.cpu === undefined ? "n/a" : formatPct(host.cpu)} icon={Cpu} accent={(host?.cpu ?? 0) > 80 ? "rose" : "primary"} hint={host?.prometheusConfigured ? t("monitoring.overview.prometheus") : t("monitoring.overview.basicMode")} trend={pctTrend(charts?.cpu)} />
        <StatsCard label={t("monitoring.overview.memory")} value={formatBytes(host?.memBytes ?? null)} icon={MemoryStick} accent="blue" hint={t("monitoring.stats.residentMemory")} trend={pctTrend(charts?.mem)} />
        <StatsCard label={t("monitoring.stats.uptime")} value={formatUptime(host?.uptimeSeconds ?? null)} icon={Clock4} accent="default" hint={t("monitoring.stats.sinceRestart")} />
        <StatsCard label={t("monitoring.stats.goroutines")} value={host?.goroutines ?? "n/a"} icon={Network} accent="default" hint={host?.fds === null || host?.fds === undefined ? t("monitoring.stats.runtime") : `${host.fds} ${t("monitoring.stats.openFds")}`} />
      </Section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Section title={t("monitoring.section.telephony")} cols={2}>
          <StatsCard label={t("monitoring.stats.sipTrunks")} value={`${data.sip.inbound}/${data.sip.outbound}`} icon={Router} accent="default" hint={`${data.sip.rules} ${t("monitoring.stats.rulesHint")}`} />
          <StatsCard label={t("monitoring.stats.dispatchRules")} value={data.sip.rules} icon={PhoneCall} accent={data.sip.rules > 0 ? "default" : "amber"} hint={t("monitoring.stats.routingHint")} />
        </Section>
        <Section title={t("monitoring.section.events")} cols={2}>
          <StatsCard label={t("monitoring.stats.errors1h")} value={data.logs.error} icon={Siren} accent={data.logs.error > 0 ? "rose" : "default"} hint={`${data.logs.warn} ${t("monitoring.stats.warningsHint")}`} />
          <StatsCard label={t("monitoring.stats.warnings1h")} value={data.logs.warn} icon={Database} accent={data.logs.warn > 0 ? "amber" : "default"} hint={`${data.logs.info} ${t("monitoring.stats.infoHint")}`} />
        </Section>
      </div>

      <OverviewDashboard data={data} cpu={cpu} ram={ram} net={net} metrics={metrics} config={config} />
    </div>
  )
}
