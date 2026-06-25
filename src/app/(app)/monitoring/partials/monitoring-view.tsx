"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Headphones, PhoneCall, Radio, RefreshCw, Router, Siren, Users } from "lucide-react"
import { StatsCard } from "@/components/shared/stats-card"
import { StatusBadge } from "@/components/shared/status-badge"
import { PageHeader } from "@/components/ui/page-header"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useI18n } from "@/lib/i18n"
import { MONITORING_TABS } from "../monitoring.constants"
import type { MonitoringData } from "../monitoring.types"
import { healthLabelKey } from "../monitoring.utils"
import { OverviewDashboard } from "./overview-dashboard"
import { TechnicalDashboard } from "./technical-dashboard"
import { SipDashboard } from "./sip-dashboard"
import { CallDashboard } from "./call-dashboard"
import { AgentDashboard } from "./agent-dashboard"
import { OtherDashboard } from "./other-dashboard"

export function MonitoringView() {
  const { t } = useI18n()
  const [data, setData] = useState<MonitoringData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    try {
      setError(null)
      const res = await fetch("/api/monitoring")
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.error || `HTTP ${res.status}`)
      }
      const result = (await res.json()) as MonitoringData
      setData(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : t("monitoring.state.errorDefault"))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 5000)
    return () => clearInterval(interval)
  }, [fetchData])

  const topStats = useMemo(() => {
    if (!data) return []
    return [
      { label: t("monitoring.stats.activeRooms"), value: `${data.rooms.active}/${data.rooms.total}`, icon: Radio, accent: "primary" as const, hint: t("monitoring.stats.activeRoomsHint") },
      { label: t("monitoring.stats.callsToday"), value: data.calls.lastDay.total, icon: Headphones, accent: "blue" as const, hint: `${data.calls.lastDay.live} ${t("monitoring.stats.callsLiveHint")}` },
      { label: t("monitoring.stats.answerRate"), value: `${data.calls.answerRate}%`, icon: PhoneCall, accent: data.calls.answerRate < 70 ? "amber" as const : "default" as const, hint: `${data.calls.failureRate}% ${t("monitoring.stats.failedHint")}` },
      { label: t("monitoring.stats.activeAgents"), value: `${data.agents.active}/${data.agents.total}`, icon: Users, accent: "default" as const, hint: t("monitoring.stats.activeAgentsHint") },
      { label: t("monitoring.stats.sipTrunks"), value: `${data.sip.inbound}/${data.sip.outbound}`, icon: Router, accent: "default" as const, hint: `${data.sip.rules} ${t("monitoring.stats.rulesHint")}` },
      { label: t("monitoring.stats.errors1h"), value: data.logs.error, icon: Siren, accent: data.logs.error > 0 ? "rose" as const : "default" as const, hint: `${data.logs.warn} ${t("monitoring.stats.warningsHint")}` },
    ]
  }, [data, t])

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("monitoring.title")} description={t("monitoring.subtitle")} />
        <div className="h-32 flex items-center justify-center text-muted-foreground">{t("monitoring.state.loading")}</div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("monitoring.title")} description={t("monitoring.subtitle")} />
        <div className="rounded-2xl bg-destructive/10 ring-1 ring-destructive/20 p-6 text-destructive">
          <p className="font-medium">{t("monitoring.state.errorTitle")}</p>
          <p className="text-sm mt-1">{error}</p>
        </div>
      </div>
    )
  }

  if (!data) return null

  const cpu = Math.round(data.system.cpu)
  const ram = Math.round(data.system.ram)
  const net = Math.round(data.system.network)
  const statusVariant = data.reliability.health === "attention" ? "ending" : data.reliability.health === "operational" ? "live" : "idle"

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("monitoring.header.title")}
        description={t("monitoring.header.description")}
        actions={
          <>
            <StatusBadge variant={statusVariant} pulse={data.reliability.health === "operational"}>
              {t(healthLabelKey(data.reliability.health))}
            </StatusBadge>
            <Button variant="outline" size="sm" onClick={fetchData}><RefreshCw className="size-4" /> {t("common.refresh")}</Button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
        {topStats.map((stat) => (
          <StatsCard key={stat.label} label={stat.label} value={stat.value} icon={stat.icon} accent={stat.accent} hint={stat.hint} />
        ))}
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="grid w-full grid-cols-2 md:grid-cols-3 xl:grid-cols-6 h-auto">
          {MONITORING_TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}><tab.icon className="size-4" /> {t(tab.labelKey)}</TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview">
          <OverviewDashboard data={data} cpu={cpu} ram={ram} net={net} />
        </TabsContent>
        <TabsContent value="technical">
          <TechnicalDashboard data={data} cpu={cpu} ram={ram} net={net} />
        </TabsContent>
        <TabsContent value="sip">
          <SipDashboard data={data} />
        </TabsContent>
        <TabsContent value="calls">
          <CallDashboard data={data} />
        </TabsContent>
        <TabsContent value="agents">
          <AgentDashboard data={data} />
        </TabsContent>
        <TabsContent value="other">
          <OtherDashboard data={data} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
