"use client"

import { useEffect, useState, useCallback } from "react"
import {
  Activity,
  AlertTriangle,
  BadgeDollarSign,
  FileText,
  Flag,
  Headphones,
  Link2,
  ListTree,
  MessageSquareText,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  PhoneOutgoing,
  Tags,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "sonner"
import {
  type CallRow,
  statusStyles,
  priorityStyles,
  sentimentStyles,
  fmtDuration,
  fmtMoney,
  currencyFor,
  transcriptRows,
  totalCost,
  labelsFrom,
  customerLabel,
  customerPhone,
} from "@/lib/call-format"
import { useI18n } from "@/lib/i18n"
import type { CallEvent } from "../calls.types"
import { StatusPill } from "./status-pill"
import { BackLink, HeaderStat } from "./detail-pieces"
import { InfoSidebar } from "./info-sidebar"
import { OverviewTab } from "./overview-tab"
import { ConversationTab } from "./conversation-tab"
import { CostsTab } from "./costs-tab"
import { TimelineTab } from "./timeline-tab"
import { RecordingsTab } from "./recordings-tab"
import { RawTab } from "./raw-tab"
import { CrmEditor } from "./crm-editor"
import { VendorTab } from "./vendor-tab"

export function CallDetailView({ callId }: { callId: number }) {
  const { t } = useI18n()
  const [call, setCall] = useState<CallRow | null>(null)
  const [events, setEvents] = useState<CallEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchCall = useCallback(async (spinner = false) => {
    if (spinner) setLoading(true)
    try {
      const [callRes, evRes] = await Promise.all([
        fetch(`/api/calls/${callId}`, { cache: "no-store" }),
        fetch(`/api/calls/${callId}/events`, { cache: "no-store" }),
      ])
      const callData = await callRes.json().catch(() => ({}))
      if (!callRes.ok) throw new Error(callData.error || `HTTP ${callRes.status}`)
      setCall(callData.call as CallRow)
      setError(null)
      if (evRes.ok) {
        const evData = await evRes.json().catch(() => ({}))
        setEvents((evData.events || []) as CallEvent[])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("calls.error.load"))
    } finally {
      setLoading(false)
    }
  }, [callId, t])

  useEffect(() => { fetchCall(true) }, [fetchCall])
  useEffect(() => {
    if (!call || !["created", "ringing", "active"].includes(call.status)) return
    const id = setInterval(() => fetchCall(false), 1500)
    return () => clearInterval(id)
  }, [call, fetchCall])

  function pickup() {
    if (!call?.room) return
    window.open(`/join?room=${encodeURIComponent(call.room)}&mic=1&video=0`, "_blank", "noopener,noreferrer")
  }

  async function hangup() {
    if (!call || !confirm(t("calls.confirm.hangup"))) return
    try {
      const res = await fetch(`/api/calls/${call.id}/hangup`, { method: "POST" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      toast.success(t("calls.toast.hungUp"))
      await fetchCall(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("calls.error.hangup"))
    }
  }

  if (loading) {
    return <div className="grid place-items-center min-h-[60vh]"><Spinner className="size-6 text-muted-foreground" /></div>
  }
  if (error || !call) {
    return (
      <div className="space-y-4">
        <BackLink />
        <EmptyState icon={AlertTriangle} title={t("calls.detail.unavailableTitle")} description={error || t("calls.detail.unavailableDescription")} />
      </div>
    )
  }

  const phone = customerPhone(call)
  const flags = labelsFrom(call.flags)
  const tags = labelsFrom(call.tags)
  const canHangup = Boolean(call.room && ["ringing", "active"].includes(call.status))
  const canJoin = Boolean(call.room) && (call.status === "active" || (call.direction === "inbound" && call.status === "ringing"))

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <BackLink />
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={!canJoin} onClick={pickup} title={canJoin ? t("calls.detail.joinLive") : t("calls.detail.notLive")}><Link2 className="size-4" /> {t("calls.detail.joinRoom")}</Button>
          <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" disabled={!canHangup} onClick={hangup}><PhoneOff className="size-4" /> {t("calls.action.hangup")}</Button>
        </div>
      </div>

      {/* Header card */}
      <div className="rounded-xl bg-card ring-1 ring-border p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="size-12 rounded-xl bg-primary/10 ring-1 ring-primary/20 grid place-items-center shrink-0">
              {call.direction === "inbound" ? <PhoneIncoming className="size-5 text-chart-2" /> : <PhoneOutgoing className="size-5 text-primary" />}
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-semibold truncate">{customerLabel(call)}</h1>
              <p className="text-sm text-muted-foreground font-mono truncate">{phone || call.sipCallId || `${t("calls.detail.callPrefix")}${call.id}`}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <StatusPill value={call.status} styles={statusStyles} title={call.error || call.disconnectReason || ""} />
                <StatusPill value={call.priority || "normal"} styles={priorityStyles} />
                <StatusPill value={call.sentiment || "neutral"} styles={sentimentStyles} />
                <Badge variant="outline" className="capitalize">{call.direction}</Badge>
                {call.disposition && <Badge variant="secondary">{call.disposition}</Badge>}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 text-end">
            <HeaderStat label={t("common.duration")} value={fmtDuration(call.durationSec)} />
            <HeaderStat label={t("calls.column.cost")} value={fmtMoney(totalCost(call), currencyFor(call.costs) || call.currency || "USD")} />
            <HeaderStat label={t("calls.detail.messages")} value={String(transcriptRows(call).length)} />
          </div>
        </div>
        {(flags.length > 0 || tags.length > 0) && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {flags.map((flag) => <Badge key={`f-${flag}`} variant="outline" className="border-warning/40 text-warning"><Flag className="size-3" /> {flag}</Badge>)}
            {tags.map((tag) => <Badge key={`t-${tag}`} variant="secondary"><Tags className="size-3" /> {tag}</Badge>)}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[300px_minmax(0,1fr)] gap-5 items-start">
        <InfoSidebar call={call} />

        <div className="rounded-xl bg-card ring-1 ring-border overflow-hidden">
          <Tabs defaultValue="overview" className="p-4">
            <TabsList className="flex flex-wrap h-auto">
              <TabsTrigger value="overview"><Activity className="size-4" /> {t("calls.tab.overview")}</TabsTrigger>
              <TabsTrigger value="conversation"><MessageSquareText className="size-4" /> {t("calls.tab.conversation")}</TabsTrigger>
              <TabsTrigger value="costs"><BadgeDollarSign className="size-4" /> {t("calls.tab.costs")}</TabsTrigger>
              <TabsTrigger value="timeline"><ListTree className="size-4" /> {t("calls.tab.timeline")}</TabsTrigger>
              <TabsTrigger value="recordings"><Headphones className="size-4" /> {t("calls.tab.recordings")}</TabsTrigger>
              <TabsTrigger value="vendor"><PhoneCall className="size-4" /> Vendor</TabsTrigger>
              <TabsTrigger value="crm"><FileText className="size-4" /> {t("calls.tab.crm")}</TabsTrigger>
              <TabsTrigger value="raw"><AlertTriangle className="size-4" /> {t("calls.tab.raw")}</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="pt-4"><OverviewTab call={call} events={events} /></TabsContent>
            <TabsContent value="conversation" className="pt-4"><ConversationTab call={call} /></TabsContent>
            <TabsContent value="costs" className="pt-4"><CostsTab call={call} /></TabsContent>
            <TabsContent value="timeline" className="pt-4"><TimelineTab call={call} events={events} /></TabsContent>
            <TabsContent value="recordings" className="pt-4"><RecordingsTab call={call} /></TabsContent>
            <TabsContent value="vendor" className="pt-4"><VendorTab call={call} /></TabsContent>
            <TabsContent value="crm" className="pt-4"><CrmEditor call={call} onUpdated={(c) => setCall(c)} /></TabsContent>
            <TabsContent value="raw" className="pt-4"><RawTab call={call} /></TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  )
}
