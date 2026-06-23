"use client"

import { ListTree } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { EmptyState } from "@/components/ui/empty-state"
import { cn } from "@/lib/utils"
import { type CallRow, callLifecycleMetrics, fmtDate, fmtDurationExact } from "@/lib/call-format"
import { useI18n } from "@/lib/i18n"
import type { CallEvent } from "../calls.types"
import { EVENT_LABEL_KEYS } from "../calls.constants"
import { humanizeEvent } from "../calls.utils"

export function TimelineTab({ call, events }: { call: CallRow; events: CallEvent[] }) {
  const { t } = useI18n()
  if (!events.length) {
    return <EmptyState icon={ListTree} title={t("calls.timeline.emptyTitle")} description={t("calls.timeline.emptyDescription")} />
  }
  const labelFor = (event: string) => (EVENT_LABEL_KEYS[event] ? t(EVENT_LABEL_KEYS[event]) : humanizeEvent(event))
  const dot: Record<string, string> = { error: "bg-destructive", warn: "bg-warning", info: "bg-primary" }
  const startTs = events[0]?.ts ?? null
  const metrics = callLifecycleMetrics(call, Date.now(), events)
  const summary: Array<[string, string]> = [
    [t(call.direction === "inbound" ? "calls.lifecycle.callerWait" : "calls.lifecycle.pickupDelay"), fmtDurationExact(metrics.pickupDelaySec)],
    [t("calls.lifecycle.connectedTalk"), fmtDurationExact(metrics.talkTimeSec)],
    [t("calls.lifecycle.sipLeg"), fmtDurationExact(metrics.sipLegSec)],
    [t("calls.lifecycle.cleanup"), fmtDurationExact(metrics.cleanupSec)],
  ]
  const messageFor = (event: CallEvent) => {
    if (event.event === "call.lifecycle.answered" && metrics.pickupDelaySec !== null) {
      const label = t(call.direction === "inbound" ? "calls.lifecycle.callerWait" : "calls.lifecycle.pickupDelay")
      return `${label}: ${fmtDurationExact(metrics.pickupDelaySec)}`
    }
    if (event.event === "call.lifecycle.ended" && metrics.talkTimeSec !== null) {
      return `${t("calls.lifecycle.connectedTalk")}: ${fmtDurationExact(metrics.talkTimeSec)}`
    }
    return event.message
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
        {summary.map(([label, value]) => (
          <div key={label} className="rounded-lg bg-accent/35 ring-1 ring-border px-3 py-2">
            <div className="text-[10px] text-muted-foreground">{label}</div>
            <div className="mt-0.5 text-xs font-semibold tabular-nums">{value}</div>
          </div>
        ))}
      </div>
      <ScrollArea className="h-[560px] pe-3">
        <ol className="relative ms-2 border-s border-border">
          {events.map((ev, index) => {
            const previousTs = events[index - 1]?.ts ?? null
            const sinceStart = startTs === null ? null : Math.max(0, ev.ts - startTs)
            const sincePrevious = previousTs === null ? null : Math.max(0, ev.ts - previousTs)
            return (
              <li key={ev.id} className="ms-4 pb-5 last:pb-0">
                <span className={cn("absolute -start-1.5 mt-1.5 size-3 rounded-full ring-4 ring-card", dot[ev.level] || "bg-muted")} />
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium">{labelFor(ev.event)}</span>
                  <Badge variant="outline" className="text-[10px] uppercase">{ev.source}</Badge>
                  {sinceStart !== null && <Badge variant="secondary" className="text-[10px]" title={t("calls.timeline.sinceStart")}>T+{fmtDurationExact(sinceStart)}</Badge>}
                  {sincePrevious !== null && <Badge variant="outline" className="text-[10px]" title={t("calls.timeline.afterPrevious")}>+{fmtDurationExact(sincePrevious)}</Badge>}
                  {ev.level !== "info" && <Badge variant="outline" className={cn("text-[10px] uppercase", ev.level === "error" ? "border-destructive/40 text-destructive" : "border-warning/40 text-warning")}>{ev.level}</Badge>}
                </div>
                <div className="text-[11px] text-muted-foreground font-mono">{fmtDate(new Date(ev.ts * 1000).toISOString())}</div>
                {messageFor(ev) && <p className="mt-1 text-xs text-muted-foreground">{messageFor(ev)}</p>}
                <code className="mt-0.5 block text-[10px] text-muted-foreground/70 font-mono">{ev.event}</code>
              </li>
            )
          })}
        </ol>
      </ScrollArea>
    </div>
  )
}
