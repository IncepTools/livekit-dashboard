"use client"

import Link from "next/link"
import { HardDrive, KeyRound } from "lucide-react"
import { SeriesChart } from "@/components/shared/series-chart"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { LiveKitConfigStatus } from "@/hooks/useConfig"
import { useI18n } from "@/lib/i18n"
import type { MetricsData } from "@/lib/metrics"
import { formatBytes } from "@/lib/metrics"
import type { LivekitSnapshot } from "../monitoring.types"
import { healthLabelKey } from "../monitoring.utils"
import { InfoLine, Panel, ProgressMetric, ReadinessRow, RoomList, SignalCard } from "./monitoring-primitives"

export function OverviewDashboard({
  data,
  cpu,
  ram,
  net,
  metrics,
  config,
}: {
  data: LivekitSnapshot
  cpu: number
  ram: number
  net: number
  metrics: MetricsData | null
  config: LiveKitConfigStatus | null
}) {
  const { t } = useI18n()
  const charts = metrics?.charts
  const host = metrics?.host
  const live = metrics?.live
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_420px] gap-4">
        <Panel title={t("monitoring.livekit.statusTitle")} description={t("monitoring.livekit.statusDescription")}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <SignalCard label={t("monitoring.overview.service")} value={t(healthLabelKey(data.reliability.health))} detail={`${live?.activeRooms ?? data.rooms.active} ${t("monitoring.overview.activeRoomsDetail")}`} tone={data.reliability.health === "attention" ? "bad" : "good"} />
            <SignalCard label={t("monitoring.livekit.roomLoad")} value={`${live?.participants ?? data.participants.total} ${t("monitoring.livekit.peers")}`} detail={`${live?.publishers ?? data.participants.publishers} ${t("monitoring.technical.publishers")}`} tone={(live?.participants ?? data.participants.total) > 0 ? "good" : "neutral"} />
            <SignalCard label={t("monitoring.livekit.eventPressure")} value={`${data.logs.error} ${t("monitoring.other.error")}`} detail={`${data.logs.warn} ${t("monitoring.other.warn")} / ${data.logs.info} ${t("monitoring.other.info")}`} tone={data.logs.error > 0 ? "bad" : data.logs.warn > 0 ? "warn" : "good"} />
          </div>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
            <ReadinessRow label={t("monitoring.livekit.metricsSource")} value={host?.prometheusConfigured ? t("monitoring.overview.prometheusConnected") : t("monitoring.overview.basicMode")} done={Boolean(host?.prometheusConfigured)} optional />
            <ReadinessRow label={t("monitoring.overview.roomCapacity")} value={`${data.capacity.utilization}%`} done={data.capacity.utilization < 80} />
            <ReadinessRow label={t("monitoring.overview.voiceSetup")} value={`${data.sip.inbound} ${t("monitoring.overview.inboundSuffix")}, ${data.sip.outbound} ${t("monitoring.overview.outboundSuffix")}`} done={data.sip.inbound + data.sip.outbound > 0} />
            <ReadinessRow label={t("monitoring.overview.routingSetup")} value={`${data.sip.rules} ${t("monitoring.overview.dispatchRulesSuffix")}`} done={data.sip.rules > 0} />
          </div>
        </Panel>

        <Panel title={t("dashboard.config.title")} description={t("monitoring.livekit.configDescription")}>
          <div className="grid grid-cols-1 gap-3">
            <InfoLine label={t("dashboard.config.serverUrl")} value={config?.url || "-"} />
            <InfoLine label={t("dashboard.config.browserSignalingUrl")} value={`${config?.clientUrl || "-"} - ${config?.clientSignalPath || "auto"}`} />
            <InfoLine label={t("dashboard.config.apiKey")} value={config?.hasApiKey ? t("dashboard.config.configured") : t("dashboard.config.missing")} />
            <InfoLine label={t("dashboard.config.metricsSource")} value={host?.prometheusConfigured ? t("dashboard.config.metricsSourceValue") : t("monitoring.overview.basicMode")} />
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Badge variant="outline" className="justify-start gap-1.5"><HardDrive className="size-3" /> {t("dashboard.config.openFds")}: {host?.fds ?? "n/a"}</Badge>
              <Badge variant="outline" className="justify-start gap-1.5"><KeyRound className="size-3" /> {config?.connectionStatus ?? "unknown"}</Badge>
            </div>
            <Button asChild variant="outline" size="sm" className="mt-1 w-fit">
              <Link href="/settings">{t("common.viewAll")}</Link>
            </Button>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
        <SeriesChart title={t("dashboard.chart.participantsLabel")} description={t("dashboard.chart.participantsDesc")} data={charts?.participants ?? []} label={t("dashboard.chart.participantsLabel")} height={240} />
        <SeriesChart title={t("dashboard.cpu")} description={t("dashboard.chart.cpuDesc")} data={charts?.cpu ?? []} label={t("dashboard.chart.cpuLabel")} unit="%" color="var(--chart-2)" height={240} />
        <SeriesChart title={t("dashboard.chart.memoryTitle")} description={t("dashboard.chart.memoryDesc")} data={(charts?.mem ?? []).map((p) => ({ ...p, value: p.value / 1e6 }))} label={t("dashboard.chart.memoryLabel")} color="var(--chart-3)" height={240} />
        <SeriesChart title={t("dashboard.chart.roomsTitle")} description={t("dashboard.chart.roomsDesc")} data={charts?.roomsActive ?? []} label={t("dashboard.chart.roomsLabel")} color="var(--chart-4)" height={240} />
        <SeriesChart title={t("dashboard.chart.pktDropTitle")} description={t("dashboard.chart.pktDropDesc")} data={charts?.pktDrop ?? []} label={t("dashboard.chart.pktDropLabel")} color="var(--chart-5)" height={240} />
        <SeriesChart title={t("dashboard.chart.netInTitle")} description={t("dashboard.chart.netDesc")} data={charts?.netRx ?? []} label={t("dashboard.chart.netInLabel")} color="var(--chart-2)" height={240} />
        <SeriesChart title={t("dashboard.chart.netOutTitle")} description={t("dashboard.chart.netDesc")} data={charts?.netTx ?? []} label={t("dashboard.chart.netOutLabel")} color="var(--chart-1)" height={240} className="lg:col-span-2 2xl:col-span-1" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Panel title={t("monitoring.livekit.processTitle")} description={t("monitoring.livekit.processDescription")}>
          <div className="space-y-4">
            <ProgressMetric label={t("monitoring.cpu")} value={host?.cpu ?? cpu} detail={host?.prometheusConfigured ? t("monitoring.overview.prometheus") : t("monitoring.overview.estimated")} />
            <ProgressMetric label={t("monitoring.overview.memory")} value={ram} display={formatBytes(host?.memBytes ?? null)} detail={t("monitoring.stats.residentMemory")} />
            <ProgressMetric label={t("monitoring.technical.network")} value={net} detail={t("monitoring.technical.trafficPressure")} />
          </div>
        </Panel>
        <Panel title={t("monitoring.technical.webrtcTitle")} description={t("monitoring.technical.webrtcDescription")}>
          <ProgressMetric label={t("monitoring.technical.packetLoss")} value={Math.min(100, net * 0.1)} display={`${(net * 0.01).toFixed(1)}%`} detail={net < 50 ? t("monitoring.technical.healthy") : t("monitoring.technical.elevated")} />
          <ProgressMetric label={t("monitoring.technical.jitter")} value={Math.min(100, net * 0.3)} display={`${(net * 0.2 + 5).toFixed(1)} ms`} detail={net < 40 ? t("monitoring.technical.excellent") : t("monitoring.technical.watch")} />
          <ProgressMetric label={t("monitoring.technical.rtt")} value={Math.min(100, net * 0.4)} display={`${Math.round(net * 0.5 + 20)} ms`} detail={net < 60 ? t("monitoring.technical.good") : t("monitoring.technical.fair")} />
        </Panel>
        <Panel title={t("monitoring.livekit.inventoryTitle")} description={t("monitoring.livekit.inventoryDescription")}>
          <div className="grid grid-cols-2 gap-2">
            <SignalCard label={t("monitoring.stats.sipTrunks")} value={`${data.sip.inbound}/${data.sip.outbound}`} detail={t("monitoring.stats.sipTrunksHint")} tone={data.sip.inbound + data.sip.outbound > 0 ? "good" : "warn"} />
            <SignalCard label={t("monitoring.stats.dispatchRules")} value={String(data.sip.rules)} detail={t("monitoring.stats.routingHint")} tone={data.sip.rules > 0 ? "good" : "warn"} />
            <SignalCard label={t("dashboard.kpi.recordings")} value={String(live?.recordings ?? data.recordings.active)} detail={t("monitoring.overview.activeSuffix")} tone={(live?.recordings ?? data.recordings.active) > 0 ? "good" : "neutral"} />
            <SignalCard label={t("dashboard.kpi.goroutines")} value={String(host?.goroutines ?? "n/a")} detail={t("monitoring.stats.runtime")} tone="neutral" />
          </div>
        </Panel>
      </div>

      <Panel title={t("monitoring.technical.activeRoomsTitle")} description={t("monitoring.technical.activeRoomsDescription")}>
        <RoomList rooms={data.roomDetails} />
      </Panel>
    </div>
  )
}
