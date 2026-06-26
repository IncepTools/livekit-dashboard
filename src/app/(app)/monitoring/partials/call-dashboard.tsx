"use client"

import { Activity, CheckCircle2, Gauge, Headphones, PhoneOff, WalletCards } from "lucide-react"
import { StatsCard } from "@/components/shared/stats-card"
import { CallVolumeChart } from "@/app/(app)/calls/partials/call-volume-chart"
import { useI18n } from "@/lib/i18n"
import type { CallsSnapshot } from "../monitoring.types"
import { fmtDuration, fmtMoney } from "../monitoring.utils"
import { MixList, Panel, RecentCalls } from "./monitoring-primitives"

export function CallDashboard({ data }: { data: CallsSnapshot }) {
  const { t } = useI18n()
  const day = data.lastDay
  const hour = data.lastHour
  const statusRows = Object.entries(day.statusCounts).sort((a, b) => b[1] - a[1])
  const directionRows = Object.entries(day.directionCounts).sort((a, b) => b[1] - a[1])
  const completed = day.statusCounts.completed ?? 0
  const attempted = completed + ((day.statusCounts.failed ?? 0) + (day.statusCounts.no_answer ?? 0) + (day.statusCounts.busy ?? 0))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatsCard
          label={t("monitoring.calls.calls24h")}
          value={day.total}
          icon={Headphones}
          accent="primary"
          hint={`${hour.total} ${t("monitoring.calls.inLastHour")}`}
        />
        <StatsCard
          label={t("monitoring.calls.liveNow")}
          value={day.live}
          icon={Activity}
          accent={day.live > 0 ? "blue" : "default"}
          hint={t("monitoring.calls.ringingActive")}
        />
        <StatsCard
          label={t("monitoring.calls.answerRate")}
          value={`${data.answerRate}%`}
          icon={CheckCircle2}
          accent={data.answerRate >= 70 ? "primary" : "amber"}
          hint={`${completed} / ${attempted} ${t("monitoring.calls.attempted")}`}
        />
        <StatsCard
          label={t("monitoring.calls.failureRate")}
          value={`${data.failureRate}%`}
          icon={PhoneOff}
          accent={data.failureRate >= 20 ? "rose" : "default"}
          hint={t("monitoring.calls.failedBusyNoAnswer")}
        />
        <StatsCard
          label={t("monitoring.calls.avgDuration")}
          value={fmtDuration(day.avgDurationSec)}
          icon={Gauge}
          accent="default"
        />
        <StatsCard
          label={t("monitoring.calls.cost24h")}
          value={fmtMoney(day.costSum)}
          icon={WalletCards}
          accent="amber"
        />
      </div>

      <CallVolumeChart />

      <div className="grid grid-cols-1 xl:grid-cols-[360px_minmax(0,1fr)] gap-4">
        <Panel title={t("monitoring.calls.mixTitle")} description={t("monitoring.calls.mixDescription")}>
          <MixList title={t("monitoring.calls.status")} rows={statusRows} total={day.total} />
          <div className="mt-5" />
          <MixList title={t("monitoring.calls.direction")} rows={directionRows} total={day.total} />
        </Panel>
        <Panel title={t("monitoring.calls.recentTitle")} description={t("monitoring.calls.recentDescription")}>
          <RecentCalls calls={data.recent} />
        </Panel>
      </div>
    </div>
  )
}
