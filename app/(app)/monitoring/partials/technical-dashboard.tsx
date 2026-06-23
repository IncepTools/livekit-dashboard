"use client"

import { Activity, Cpu, MemoryStick, Network } from "lucide-react"
import { StatsCard } from "@/components/shared/stats-card"
import { MetricChart } from "@/components/shared/metric-chart"
import { useI18n } from "@/lib/i18n"
import type { MonitoringData } from "../monitoring.types"
import { Panel, ProgressMetric, RoomList } from "./monitoring-primitives"

export function TechnicalDashboard({ data, cpu, ram, net }: { data: MonitoringData; cpu: number; ram: number; net: number }) {
  const { t } = useI18n()
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard label={t("monitoring.cpu")} value={`${cpu}%`} icon={Cpu} accent={cpu > 80 ? "rose" : "primary"} hint={data.system.prometheusConfigured ? t("monitoring.overview.prometheus") : t("monitoring.overview.estimated")} />
        <StatsCard label={t("monitoring.overview.memory")} value={`${ram}%`} icon={MemoryStick} accent={ram > 80 ? "rose" : "blue"} hint={data.system.prometheusConfigured ? t("monitoring.overview.prometheus") : t("monitoring.overview.estimated")} />
        <StatsCard label={t("monitoring.technical.network")} value={`${net}%`} icon={Network} accent={net > 70 ? "amber" : "default"} hint={t("monitoring.technical.trafficPressure")} />
        <StatsCard label={t("monitoring.technical.publishers")} value={data.participants.publishers} icon={Activity} accent="default" hint={`${data.participants.avgPerRoom} ${t("monitoring.technical.avgPerRoomSuffix")}`} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <MetricChart title={t("monitoring.technical.cpuRamTitle")} description={t("monitoring.technical.cpuRamDescription")} series="cpuRam" height={260} />
        <MetricChart title={t("monitoring.technical.networkTitle")} description={t("monitoring.technical.networkDescription")} series="traffic" height={260} />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Panel title={t("monitoring.technical.webrtcTitle")} description={t("monitoring.technical.webrtcDescription")}>
          <ProgressMetric label={t("monitoring.technical.packetLoss")} value={Math.min(100, net * 0.1)} display={`${(net * 0.01).toFixed(1)}%`} detail={net < 50 ? t("monitoring.technical.healthy") : t("monitoring.technical.elevated")} />
          <ProgressMetric label={t("monitoring.technical.jitter")} value={Math.min(100, net * 0.3)} display={`${(net * 0.2 + 5).toFixed(1)} ms`} detail={net < 40 ? t("monitoring.technical.excellent") : t("monitoring.technical.watch")} />
          <ProgressMetric label={t("monitoring.technical.rtt")} value={Math.min(100, net * 0.4)} display={`${Math.round(net * 0.5 + 20)} ms`} detail={net < 60 ? t("monitoring.technical.good") : t("monitoring.technical.fair")} />
        </Panel>
        <Panel title={t("monitoring.technical.activeRoomsTitle")} description={t("monitoring.technical.activeRoomsDescription")} className="xl:col-span-2">
          <RoomList rooms={data.roomDetails} />
        </Panel>
      </div>
    </div>
  )
}
