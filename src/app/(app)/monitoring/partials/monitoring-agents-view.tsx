"use client"

import { RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useMonitoringResource } from "@/hooks/useMonitoringResource"
import { useI18n } from "@/lib/i18n"
import type { AgentsSnapshot } from "../monitoring.types"
import { AgentDashboard } from "./agent-dashboard"
import { MonitoringState } from "./monitoring-state"

export function MonitoringAgentsView() {
  const { t } = useI18n()
  const { data, loading, error, refetch } = useMonitoringResource<AgentsSnapshot>("/api/monitoring/agents")
  if (!data) return <MonitoringState loading={loading} error={error} />
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={refetch}><RefreshCw className="size-4" /> {t("common.refresh")}</Button>
      </div>
      <AgentDashboard data={data} />
    </div>
  )
}
