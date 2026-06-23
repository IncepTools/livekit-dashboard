"use client"

import { Wifi, Headphones, Radio, ShieldCheck } from "lucide-react"
import { useI18n } from "@/lib/i18n"
import type { CallSessionStatus } from "@/components/shared/livekit-call-session"
import { TERMINAL } from "../dialer.constants"
import { audioLabelFor } from "../dialer.utils"
import { AgentMetric } from "./agent-metric"

export function AgentStrip({
  trunkName,
  fromNumber,
  callStatus,
  sessionStatus,
  participantCount,
}: {
  trunkName: string
  fromNumber: string
  callStatus: string
  sessionStatus: CallSessionStatus
  participantCount: number
}) {
  const { t } = useI18n()
  const connected = sessionStatus === "connected"

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
      <AgentMetric icon={Headphones} label={t("dialer.metric.agent")} value={connected ? t("dialer.agent.onCall") : t("dialer.agent.ready")} tone={connected ? "success" : "default"} />
      <AgentMetric icon={Radio} label={t("dialer.metric.line")} value={trunkName} detail={fromNumber} />
      <AgentMetric icon={ShieldCheck} label={t("dialer.metric.callState")} value={callStatus} tone={TERMINAL.includes(callStatus) ? "muted" : "default"} />
      <AgentMetric icon={Wifi} label={t("dialer.metric.room")} value={t(audioLabelFor(sessionStatus))} detail={`${participantCount} ${t("dialer.metric.participants")}`} tone={connected ? "success" : sessionStatus === "failed" ? "danger" : "muted"} />
    </div>
  )
}
