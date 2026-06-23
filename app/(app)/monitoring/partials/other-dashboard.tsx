"use client"

import Link from "next/link"
import { Disc, ScrollText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/lib/i18n"
import type { MonitoringData } from "../monitoring.types"
import { fmtRelative } from "../monitoring.utils"
import { EmptyLine, Panel, ProgressMetric, SignalCard } from "./monitoring-primitives"

export function OtherDashboard({ data }: { data: MonitoringData }) {
  const { t } = useI18n()
  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
      <Panel title={t("monitoring.other.reliabilityTitle")} description={t("monitoring.other.reliabilityDescription")}>
        <ProgressMetric label={t("monitoring.other.errorRate")} value={data.reliability.errorRate} display={`${data.reliability.errorRate}%`} detail={`${data.logs.error} ${t("monitoring.other.errorsEvents")} ${data.reliability.eventTotal1h} ${t("monitoring.other.eventsSuffix")}`} />
        <ProgressMetric label={t("monitoring.other.warningRate")} value={data.reliability.warningRate} display={`${data.reliability.warningRate}%`} detail={`${data.logs.warn} ${t("monitoring.other.warningsSuffix")}`} />
        <ProgressMetric label={t("monitoring.other.capacity")} value={data.reliability.capacityUtilization} display={`${data.reliability.capacityUtilization}%`} detail={`${data.participants.total} ${t("monitoring.other.participantsSuffix")}`} />
      </Panel>
      <Panel title={t("monitoring.other.recordingsTitle")} description={t("monitoring.other.recordingsDescription")}>
        {data.recordings.egress.length === 0 ? (
          <EmptyLine icon={Disc} title={t("monitoring.other.noEgressTitle")} detail={`${data.recordings.active} ${t("monitoring.other.activeRoomRecordings")}`} />
        ) : (
          <div className="space-y-2">
            {data.recordings.egress.map((egress) => (
              <div key={egress.id} className="rounded-xl bg-accent/35 ring-1 ring-border p-3">
                <div className="text-sm font-semibold truncate">{egress.roomName}</div>
                <div className="text-[11px] text-muted-foreground">{egress.status} - {fmtRelative(egress.startedAt)}</div>
              </div>
            ))}
          </div>
        )}
      </Panel>
      <Panel title={t("monitoring.other.eventFlowTitle")} description={t("monitoring.other.eventFlowDescription")}>
        <div className="grid grid-cols-3 gap-3">
          <SignalCard label={t("monitoring.other.info")} value={String(data.logs.info)} detail={t("monitoring.other.oneHour")} tone="neutral" />
          <SignalCard label={t("monitoring.other.warn")} value={String(data.logs.warn)} detail={t("monitoring.other.oneHour")} tone={data.logs.warn > 0 ? "warn" : "neutral"} />
          <SignalCard label={t("monitoring.other.error")} value={String(data.logs.error)} detail={t("monitoring.other.oneHour")} tone={data.logs.error > 0 ? "bad" : "good"} />
        </div>
        <Button asChild variant="outline" size="sm" className="mt-4">
          <Link href="/logs"><ScrollText className="size-4" /> {t("monitoring.other.viewLogs")}</Link>
        </Button>
      </Panel>
    </div>
  )
}
