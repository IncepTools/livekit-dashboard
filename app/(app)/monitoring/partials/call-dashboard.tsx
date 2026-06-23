"use client"

import { Activity, Gauge, Headphones, WalletCards } from "lucide-react"
import { StatsCard } from "@/components/shared/stats-card"
import { useI18n } from "@/lib/i18n"
import type { MonitoringData } from "../monitoring.types"
import { fmtDuration, fmtMoney } from "../monitoring.utils"
import { MixList, Panel, RecentCalls } from "./monitoring-primitives"

export function CallDashboard({ data }: { data: MonitoringData }) {
  const { t } = useI18n()
  const statusRows = Object.entries(data.calls.lastDay.statusCounts).sort((a, b) => b[1] - a[1])
  const directionRows = Object.entries(data.calls.lastDay.directionCounts).sort((a, b) => b[1] - a[1])
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatsCard label={t("monitoring.calls.calls24h")} value={data.calls.lastDay.total} icon={Headphones} accent="primary" />
        <StatsCard label={t("monitoring.calls.liveNow")} value={data.calls.lastDay.live} icon={Activity} accent="blue" />
        <StatsCard label={t("monitoring.calls.avgDuration")} value={fmtDuration(data.calls.lastDay.avgDurationSec)} icon={Gauge} accent="default" />
        <StatsCard label={t("monitoring.calls.cost24h")} value={fmtMoney(data.calls.lastDay.costSum)} icon={WalletCards} accent="amber" />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[360px_minmax(0,1fr)] gap-4">
        <Panel title={t("monitoring.calls.mixTitle")} description={t("monitoring.calls.mixDescription")}>
          <MixList title={t("monitoring.calls.status")} rows={statusRows} total={data.calls.lastDay.total} />
          <div className="mt-5" />
          <MixList title={t("monitoring.calls.direction")} rows={directionRows} total={data.calls.lastDay.total} />
        </Panel>
        <Panel title={t("monitoring.calls.recentTitle")} description={t("monitoring.calls.recentDescription")}>
          <RecentCalls calls={data.calls.recent} />
        </Panel>
      </div>
    </div>
  )
}
