"use client"

import { BarChart3, Headphones, Router, Users } from "lucide-react"
import { StatsCard } from "@/components/shared/stats-card"
import { useI18n } from "@/lib/i18n"
import type { MonitoringData } from "../monitoring.types"
import { fmtDuration, fmtMoney, fmtRelative } from "../monitoring.utils"
import { EmptyLine, Metric, Panel } from "./monitoring-primitives"

export function AgentDashboard({ data }: { data: MonitoringData }) {
  const { t } = useI18n()
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatsCard label={t("monitoring.agents.known")} value={data.agents.total} icon={Users} accent="primary" />
        <StatsCard label={t("monitoring.agents.live")} value={data.agents.active} icon={Headphones} accent="blue" />
        <StatsCard label={t("monitoring.agents.queues")} value={data.calls.facets.queues.length} icon={Router} accent="default" />
        <StatsCard label={t("monitoring.agents.campaigns")} value={data.calls.facets.campaigns.length} icon={BarChart3} accent="default" />
      </div>
      <Panel title={t("monitoring.agents.performanceTitle")} description={t("monitoring.agents.performanceDescription")}>
        {data.agents.rows.length === 0 ? (
          <EmptyLine icon={Users} title={t("monitoring.agents.noActivityTitle")} detail={t("monitoring.agents.noActivityDetail")} />
        ) : (
          <div className="space-y-2">
            {data.agents.rows.map((agent) => (
              <div key={agent.name} className="grid grid-cols-2 xl:grid-cols-[minmax(160px,1fr)_80px_90px_110px_120px_110px] gap-3 items-center rounded-xl bg-accent/35 ring-1 ring-border p-3">
                <div className="min-w-0 col-span-2 xl:col-span-1">
                  <div className="text-sm font-semibold truncate">{agent.name}</div>
                  <div className="text-[11px] text-muted-foreground">{agent.live} {t("monitoring.agents.liveLast")} {fmtRelative(agent.lastCallAt)}</div>
                </div>
                <Metric label={t("monitoring.agents.calls")} value={String(agent.calls)} />
                <Metric label={t("monitoring.agents.answer")} value={`${agent.answerRate}%`} />
                <Metric label={t("monitoring.agents.avgTime")} value={fmtDuration(agent.avgDurationSec)} />
                <Metric label={t("monitoring.agents.negative")} value={String(agent.negative)} />
                <Metric label={t("monitoring.agents.cost")} value={fmtMoney(agent.cost)} />
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  )
}
