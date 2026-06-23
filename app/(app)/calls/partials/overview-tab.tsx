"use client"

import { Clock, FileText } from "lucide-react"
import { type CallRow, callLifecycleMetrics, fmtDate, fmtDurationExact, qualityScore } from "@/lib/call-format"
import { useI18n } from "@/lib/i18n"
import { Signal, SectionTitle } from "./detail-pieces"

export function OverviewTab({ call }: { call: CallRow }) {
  const { t } = useI18n()
  const quality = qualityScore(call)
  const metrics = callLifecycleMetrics(call)
  const lifecycle: Array<[string, string]> = [
    [t("common.created"), fmtDate(call.createdAt)],
    [t("calls.lifecycle.started"), fmtDate(call.startedAt)],
    [t("calls.lifecycle.answered"), fmtDate(call.answeredAt)],
    [t("calls.lifecycle.ended"), fmtDate(call.endedAt)],
  ]
  const timing: Array<[string, string]> = [
    [t("calls.lifecycle.pickupDelay"), fmtDurationExact(metrics.pickupDelaySec)],
    [t("calls.lifecycle.talkTime"), fmtDurationExact(metrics.talkTimeSec)],
    [t("calls.lifecycle.totalElapsed"), fmtDurationExact(metrics.totalElapsedSec)],
  ]
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Signal label={t("calls.signal.quality")} value={quality === null ? "-" : `${Math.round(quality)}%`} tone={quality !== null && quality < 70 ? "bad" : quality !== null ? "good" : "neutral"} />
        <Signal label={t("calls.signal.sentiment")} value={call.sentiment || "-"} tone={call.sentiment === "negative" ? "bad" : call.sentiment === "positive" ? "good" : "neutral"} />
        <Signal label={t("calls.signal.intent")} value={call.intent || "-"} tone="neutral" />
        <Signal label={t("calls.signal.disposition")} value={call.disposition || "-"} tone="neutral" />
      </div>

      <div className="border-t border-border pt-4 space-y-2">
        <SectionTitle icon={FileText} title={t("calls.section.summary")} />
        <p className="text-sm leading-6 text-muted-foreground whitespace-pre-wrap">{call.summary || t("calls.overview.noSummary")}</p>
      </div>

      {call.notes && (
        <div className="border-t border-border pt-4 space-y-2">
          <SectionTitle icon={FileText} title={t("calls.section.notes")} />
          <p className="text-sm leading-6 text-muted-foreground whitespace-pre-wrap">{call.notes}</p>
        </div>
      )}

      <div className="border-t border-border pt-4">
        <SectionTitle icon={Clock} title={t("calls.section.lifecycle")} />
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {lifecycle.map(([label, value]) => (
            <div key={label} className="rounded-xl bg-accent/35 ring-1 ring-border p-3">
              <div className="text-[11px] text-muted-foreground">{label}</div>
              <div className="mt-1 text-xs font-medium">{value}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {timing.map(([label, value]) => (
            <div key={label} className="rounded-xl bg-accent/35 ring-1 ring-border p-3">
              <div className="text-[11px] text-muted-foreground">{label}</div>
              <div className="mt-1 text-xs font-medium tabular-nums">{value}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
