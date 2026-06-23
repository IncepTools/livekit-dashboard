"use client"

import { PhoneCall, Router, ShieldCheck, Signal } from "lucide-react"
import { StatsCard } from "@/components/shared/stats-card"
import { Badge } from "@/components/ui/badge"
import { useI18n } from "@/lib/i18n"
import type { MonitoringData } from "../monitoring.types"
import { EmptyLine, InfoLine, Panel } from "./monitoring-primitives"

export function SipDashboard({ data }: { data: MonitoringData }) {
  const { t } = useI18n()
  const hasTrunks = data.sip.inbound + data.sip.outbound > 0
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatsCard label={t("monitoring.sip.inboundTrunks")} value={data.sip.inbound} icon={Signal} accent="primary" />
        <StatsCard label={t("monitoring.sip.outboundTrunks")} value={data.sip.outbound} icon={PhoneCall} accent="blue" />
        <StatsCard label={t("monitoring.sip.dispatchRules")} value={data.sip.rules} icon={Router} accent="default" />
        <StatsCard label={t("monitoring.sip.readiness")} value={hasTrunks ? t("monitoring.sip.ready") : t("monitoring.sip.missing")} icon={ShieldCheck} accent={hasTrunks ? "default" : "amber"} />
      </div>
      <Panel title={t("monitoring.sip.inventoryTitle")} description={t("monitoring.sip.inventoryDescription")}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {data.sip.trunks.length === 0 ? (
            <EmptyLine icon={Router} title={t("monitoring.sip.noTrunksTitle")} detail={t("monitoring.sip.noTrunksDetail")} />
          ) : data.sip.trunks.map((trunk) => (
            <div key={`${trunk.type}-${trunk.id}`} className="rounded-xl bg-accent/35 ring-1 ring-border p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{trunk.name}</div>
                  <div className="text-[11px] text-muted-foreground font-mono truncate">{trunk.id}</div>
                </div>
                <Badge variant={trunk.type === "inbound" ? "default" : "secondary"}>{trunk.type === "inbound" ? t("monitoring.sip.inbound") : t("monitoring.sip.outbound")}</Badge>
              </div>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-muted-foreground">
                <InfoLine label={t("monitoring.sip.address")} value={trunk.address || "-"} />
                <InfoLine label={t("monitoring.sip.numbers")} value={trunk.numbers.length ? trunk.numbers.join(", ") : "-"} />
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  )
}
