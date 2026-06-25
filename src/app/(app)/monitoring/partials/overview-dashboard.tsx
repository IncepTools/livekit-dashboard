"use client"

import { useI18n } from "@/lib/i18n"
import type { MonitoringData } from "../monitoring.types"
import { healthLabelKey } from "../monitoring.utils"
import { Panel, ProgressMetric, ReadinessRow, SignalCard } from "./monitoring-primitives"

export function OverviewDashboard({ data, cpu, ram, net }: { data: MonitoringData; cpu: number; ram: number; net: number }) {
  const { t } = useI18n()
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_420px] gap-4">
      <Panel title={t("monitoring.overview.statusTitle")} description={t("monitoring.overview.statusDescription")}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <SignalCard label={t("monitoring.overview.service")} value={t(healthLabelKey(data.reliability.health))} detail={`${data.rooms.active} ${t("monitoring.overview.activeRoomsDetail")}`} tone={data.reliability.health === "attention" ? "bad" : "good"} />
          <SignalCard label={t("monitoring.overview.callFlow")} value={`${data.calls.lastDay.total} ${t("monitoring.overview.todaySuffix")}`} detail={`${data.calls.lastHour.total} ${t("monitoring.overview.lastHourDetail")}`} tone={data.calls.failureRate > 20 ? "warn" : "good"} />
          <SignalCard label={t("monitoring.overview.customersWaiting")} value={`${data.calls.lastDay.live} ${t("monitoring.overview.liveSuffix")}`} detail={`${data.participants.total} ${t("monitoring.overview.connectedParticipants")}`} tone={data.calls.lastDay.live > 0 ? "good" : "neutral"} />
        </div>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          <ReadinessRow label={t("monitoring.overview.voiceSetup")} value={`${data.sip.inbound} ${t("monitoring.overview.inboundSuffix")}, ${data.sip.outbound} ${t("monitoring.overview.outboundSuffix")}`} done={data.sip.inbound + data.sip.outbound > 0} />
          <ReadinessRow label={t("monitoring.overview.routingSetup")} value={`${data.sip.rules} ${t("monitoring.overview.dispatchRulesSuffix")}`} done={data.sip.rules > 0} />
          <ReadinessRow label={t("monitoring.overview.recording")} value={`${data.recordings.active} ${t("monitoring.overview.activeSuffix")}`} done={data.recordings.active > 0} optional />
          <ReadinessRow label={t("monitoring.overview.technicalMetrics")} value={data.system.prometheusConfigured ? t("monitoring.overview.prometheusConnected") : t("monitoring.overview.basicMode")} done={data.system.prometheusConfigured} optional />
        </div>
      </Panel>

      <Panel title={t("monitoring.overview.snapshotTitle")} description={t("monitoring.overview.snapshotDescription")}>
        <div className="space-y-4">
          <ProgressMetric label={t("monitoring.overview.roomCapacity")} value={data.capacity.utilization} detail={`${data.participants.total}/${data.capacity.max || t("monitoring.overview.unlimited")} ${t("monitoring.overview.participantsSuffix")}`} />
          <ProgressMetric label={t("monitoring.cpu")} value={cpu} detail={data.system.prometheusConfigured ? t("monitoring.overview.prometheus") : t("monitoring.overview.estimated")} />
          <ProgressMetric label={t("monitoring.overview.memory")} value={ram} detail={data.system.prometheusConfigured ? t("monitoring.overview.prometheus") : t("monitoring.overview.estimated")} />
          <ProgressMetric label={t("monitoring.overview.network")} value={net} detail={t("monitoring.overview.aggregateTraffic")} />
        </div>
      </Panel>
    </div>
  )
}
