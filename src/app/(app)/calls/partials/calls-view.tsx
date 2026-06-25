"use client"

import { useEffect, useState, useCallback, useMemo } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Link2,
  Phone,
  PhoneIncoming,
  PhoneOff,
  PhoneOutgoing,
  Plus,
  RefreshCw,
  Search,
  WalletCards,
  Activity,
  CheckCircle2,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import { TableSkeletonRows } from "@/components/ui/table-skeleton"
import { toast } from "sonner"
import { useI18n } from "@/lib/i18n"
import {
  type CallRow,
  type CallStats,
  type CallFacets,
  STATUS_OPTIONS,
  PRIORITY_OPTIONS,
  SENTIMENT_OPTIONS,
  statusStyles,
  priorityStyles,
  sentimentStyles,
  fmtDuration,
  fmtDurationExact,
  fmtMoney,
  fmtRelative,
  fmtDate,
  totalCost,
  currencyFor,
  labelsFrom,
  customerLabel,
  customerPhone,
  callLifecycleMetrics,
} from "@/lib/call-format"
import { SORT_OPTIONS, COUNT_FORMATTER, EMPTY_STATS } from "../calls.constants"
import { FilterSelect } from "./filter-select"
import { StatusPill } from "./status-pill"
import { MiniMetric } from "./mini-metric"

function humanizeReason(value: string | null | undefined): string | null {
  if (!value) return null
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

export function CallsView() {
  const { t } = useI18n()
  const router = useRouter()
  const initialQ = useSearchParams().get("q") ?? ""
  const [calls, setCalls] = useState<CallRow[]>([])
  const [stats, setStats] = useState<CallStats>(EMPTY_STATS)
  const [facets, setFacets] = useState<CallFacets>({ agents: [], campaigns: [], queues: [] })
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(50)
  const [direction, setDirection] = useState("all")
  const [status, setStatus] = useState("all")
  const [priority, setPriority] = useState("all")
  const [sentiment, setSentiment] = useState("all")
  const [agent, setAgent] = useState("all")
  const [campaign, setCampaign] = useState("all")
  const [queue, setQueue] = useState("all")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [sort, setSort] = useState("createdAt:DESC")
  const [q, setQ] = useState(initialQ)
  const [debouncedQ, setDebouncedQ] = useState(initialQ)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(q), 350)
    return () => clearTimeout(id)
  }, [q])

  useEffect(() => { setPage(1) }, [direction, status, priority, sentiment, agent, campaign, queue, from, to, sort, debouncedQ])

  const fetchCalls = useCallback(async (spinner = false) => {
    if (spinner) setLoading(true)
    try {
      const [sortField, sortOrder] = sort.split(":")
      const p = new URLSearchParams({ page: String(page), pageSize: String(pageSize), sort: sortField, order: sortOrder })
      if (direction !== "all") p.set("direction", direction)
      if (status !== "all") p.set("status", status)
      if (priority !== "all") p.set("priority", priority)
      if (sentiment !== "all") p.set("sentiment", sentiment)
      if (agent !== "all") p.set("agent", agent)
      if (campaign !== "all") p.set("campaign", campaign)
      if (queue !== "all") p.set("queue", queue)
      if (from) p.set("from", String(Math.floor(new Date(from).getTime() / 1000)))
      if (to) p.set("to", String(Math.floor(new Date(to).getTime() / 1000)))
      if (debouncedQ) p.set("q", debouncedQ)
      const res = await fetch(`/api/calls?${p}`)
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setCalls((data.calls || []) as CallRow[])
        setStats((data.stats as CallStats) || EMPTY_STATS)
        if (data.facets) setFacets(data.facets as CallFacets)
        setTotal(data.total || 0)
        setTotalPages(data.totalPages || 1)
        setError(null)
      } else {
        setCalls([]); setStats(EMPTY_STATS); setTotal(0); setTotalPages(1)
        setError(data.error || `HTTP ${res.status}`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("calls.error.fetch"))
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, direction, status, priority, sentiment, agent, campaign, queue, from, to, sort, debouncedQ, t])

  useEffect(() => { fetchCalls(true) }, [fetchCalls])
  useEffect(() => {
    if (page !== 1) return
    const id = setInterval(() => fetchCalls(false), 5000)
    return () => clearInterval(id)
  }, [page, fetchCalls])

  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1
  const rangeEnd = Math.min(total, page * pageSize)

  const filtersActive = useMemo(
    () => [direction, status, priority, sentiment, agent, campaign, queue].some((v) => v !== "all") || Boolean(from || to || debouncedQ),
    [direction, status, priority, sentiment, agent, campaign, queue, from, to, debouncedQ],
  )

  function resetFilters() {
    setDirection("all"); setStatus("all"); setPriority("all"); setSentiment("all")
    setAgent("all"); setCampaign("all"); setQueue("all"); setFrom(""); setTo(""); setQ("")
  }

  function pickupCall(call: CallRow) {
    if (!call.room) return
    window.open(`/join?room=${encodeURIComponent(call.room)}&mic=1&video=0`, "_blank", "noopener,noreferrer")
  }

  async function hangupCall(call: CallRow) {
    if (!confirm(t("calls.confirm.hangup"))) return
    try {
      const res = await fetch(`/api/calls/${call.id}/hangup`, { method: "POST" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      toast.success(t("calls.toast.hungUp"))
      await fetchCalls(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("calls.error.hangup"))
    }
  }

  const completed = (stats.statusCounts.completed ?? 0)

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("calls.title")}
        description={t("calls.description")}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => fetchCalls(true)}><RefreshCw className="size-4" /> {t("common.refresh")}</Button>
            <Button size="sm" asChild><Link href="/dialer"><Plus className="size-4" /> {t("calls.action.newCall")}</Link></Button>
          </>
        }
      />

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <MiniMetric icon={Phone} label={t("calls.metric.totalCalls")} value={COUNT_FORMATTER.format(stats.total)} detail={`${stats.directionCounts.inbound ?? 0} ${t("calls.metric.in")} · ${stats.directionCounts.outbound ?? 0} ${t("calls.metric.out")}`} />
        <MiniMetric icon={Activity} label={t("calls.metric.liveNow")} value={String(stats.live)} detail={t("calls.metric.liveDetail")} tone={stats.live > 0 ? "live" : "default"} />
        <MiniMetric icon={CheckCircle2} label={t("calls.metric.completed")} value={COUNT_FORMATTER.format(completed)} detail={`${t("calls.metric.avg")} ${fmtDuration(stats.avgDurationSec)}`} />
        <MiniMetric icon={WalletCards} label={t("calls.metric.totalSpend")} value={fmtMoney(stats.costSum, "USD")} detail={t("calls.metric.spendDetail")} />
      </div>

      <div className="rounded-xl bg-card ring-1 ring-border p-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="size-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("calls.search.placeholder")} className="ps-9" />
          </div>
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>{SORT_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{t(o.labelKey)}</SelectItem>)}</SelectContent>
          </Select>
          {filtersActive && (
            <Button variant="ghost" size="sm" onClick={resetFilters}><X className="size-4" /> {t("calls.action.clear")}</Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect value={direction} onChange={setDirection} placeholder={t("calls.filter.direction")} options={[["all", t("calls.filter.allDirections")], ["inbound", t("calls.direction.inbound")], ["outbound", t("calls.direction.outbound")]]} />
          <FilterSelect value={status} onChange={setStatus} placeholder={t("common.status")} options={[["all", t("calls.filter.allStatuses")], ...STATUS_OPTIONS.map((s) => [s, s] as [string, string])]} />
          <FilterSelect value={priority} onChange={setPriority} placeholder={t("calls.filter.priority")} options={[["all", t("calls.filter.allPriorities")], ...PRIORITY_OPTIONS.map((s) => [s, s] as [string, string])]} />
          <FilterSelect value={sentiment} onChange={setSentiment} placeholder={t("calls.filter.sentiment")} options={[["all", t("calls.filter.allSentiment")], ...SENTIMENT_OPTIONS.map((s) => [s, s] as [string, string])]} />
          {facets.agents.length > 0 && <FilterSelect value={agent} onChange={setAgent} placeholder={t("calls.filter.agent")} options={[["all", t("calls.filter.allAgents")], ...facets.agents.map((s) => [s, s] as [string, string])]} />}
          {facets.campaigns.length > 0 && <FilterSelect value={campaign} onChange={setCampaign} placeholder={t("calls.filter.campaign")} options={[["all", t("calls.filter.allCampaigns")], ...facets.campaigns.map((s) => [s, s] as [string, string])]} />}
          {facets.queues.length > 0 && <FilterSelect value={queue} onChange={setQueue} placeholder={t("calls.filter.queue")} options={[["all", t("calls.filter.allQueues")], ...facets.queues.map((s) => [s, s] as [string, string])]} />}
          <div className="flex items-center gap-1.5">
            <Clock className="size-4 text-muted-foreground" />
            <Input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} className="w-[200px]" title={t("calls.filter.from")} />
            <span className="text-muted-foreground text-xs">→</span>
            <Input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} className="w-[200px]" title={t("calls.filter.to")} />
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>
      )}

      <div className="rounded-xl bg-card ring-1 ring-border overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent border-border">
                <TableHead className="w-36">{t("calls.column.time")}</TableHead>
                <TableHead>{t("calls.column.contact")}</TableHead>
                <TableHead>{t("calls.column.directionLine")}</TableHead>
                <TableHead>{t("calls.column.agentQueue")}</TableHead>
                <TableHead>{t("common.status")}</TableHead>
                <TableHead className="text-end">{t("calls.column.wait")}</TableHead>
                <TableHead className="text-end">{t("calls.column.talk")}</TableHead>
                <TableHead className="text-end">{t("calls.column.elapsed")}</TableHead>
                <TableHead>{t("calls.column.endReason")}</TableHead>
                <TableHead className="text-end">{t("calls.column.cost")}</TableHead>
                <TableHead className="w-[112px] text-end">{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableSkeletonRows rows={10} cols={11} />
              ) : calls.length === 0 ? (
                <TableRow className="hover:bg-transparent"><TableCell colSpan={11} className="p-0">
                  <EmptyState icon={PhoneOutgoing} title={t("calls.empty.title")} description={t("calls.empty.description")} />
                </TableCell></TableRow>
              ) : (
                calls.map((call) => {
                  const flags = labelsFrom(call.flags)
                  const phone = customerPhone(call)
                  const joinable = Boolean(call.room) && (call.status === "active" || (call.direction === "inbound" && call.status === "ringing"))
                  const metrics = callLifecycleMetrics(call)
                  const from = call.fromNumber || "-"
                  const to = call.toNumber || "-"
                  const routeDetail = [call.queueName, call.campaignName].filter(Boolean).join(" / ")
                  const agentLabel = call.agentName || call.agentId
                    || (call.status === "ringing" ? t("calls.row.waitingForAgent") : call.status === "no_answer" ? t("calls.row.notAnswered") : "-")
                  const lineMeta = call.trunkId || call.region || call.sipCallId || "-"
                  const endReason = humanizeReason(call.error || call.disconnectReason || call.disposition)
                    || (call.status === "active" ? t("common.live") : call.status === "ringing" ? t("calls.row.awaitingAnswer") : "-")
                  const showPriority = Boolean(call.priority && call.priority !== "normal")
                  const showSentiment = Boolean(call.sentiment && call.sentiment !== "neutral")
                  return (
                    <TableRow key={call.id} className="border-border cursor-pointer" onClick={() => router.push(`/calls/${call.id}`)}>
                      <TableCell className="whitespace-nowrap">
                        <div className="text-xs font-medium">{fmtRelative(call.createdAt)}</div>
                        <div className="text-[10px] text-muted-foreground font-mono" title={fmtDate(call.createdAt)}>#{call.id}</div>
                      </TableCell>
                      <TableCell>
                        <div className="min-w-[170px]">
                          <div className="flex items-center gap-2 text-sm font-medium">
                            <span className="truncate max-w-[200px]">{customerLabel(call)}</span>
                          </div>
                          <div className="text-[11px] text-muted-foreground font-mono truncate max-w-[220px]">{phone || call.sipCallId || "-"}</div>
                          {call.customerCompany && <div className="text-[11px] text-muted-foreground truncate max-w-[220px]">{call.customerCompany}</div>}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="min-w-[190px]">
                          <div className="flex items-center gap-2 text-sm font-medium">
                            {call.direction === "inbound" ? <PhoneIncoming className="size-3.5 text-chart-2 shrink-0" /> : <PhoneOutgoing className="size-3.5 text-primary shrink-0" />}
                            <span>{t(`calls.direction.${call.direction}`)}</span>
                          </div>
                          <div className="text-[11px] text-muted-foreground font-mono truncate max-w-[230px]">{from} -&gt; {to}</div>
                          <div className="text-[11px] text-muted-foreground truncate max-w-[230px]">{lineMeta}</div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm truncate max-w-[170px]">{agentLabel}</div>
                        <div className="text-[11px] text-muted-foreground truncate max-w-[170px]">{routeDetail || "-"}</div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <StatusPill value={call.status} styles={statusStyles} title={call.error || call.disconnectReason || ""} />
                          {(showPriority || showSentiment) && (
                            <div className="flex flex-wrap gap-1">
                              {showPriority && <StatusPill value={call.priority || "normal"} styles={priorityStyles} />}
                              {showSentiment && <StatusPill value={call.sentiment || "neutral"} styles={sentimentStyles} />}
                            </div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-end text-sm tabular-nums">{fmtDurationExact(metrics.pickupDelaySec)}</TableCell>
                      <TableCell className="text-end text-sm tabular-nums">{fmtDurationExact(metrics.talkTimeSec ?? call.durationSec)}</TableCell>
                      <TableCell className="text-end text-sm tabular-nums">{fmtDurationExact(metrics.totalElapsedSec)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        <div className="max-w-[170px] truncate" title={call.error || call.disconnectReason || call.disposition || ""}>{endReason}</div>
                      </TableCell>
                      <TableCell className="text-end text-sm tabular-nums">{fmtMoney(totalCost(call), currencyFor(call.costs) || call.currency || "USD")}</TableCell>
                      <TableCell className="text-end">
                        <div className="inline-flex items-center gap-1">
                          {flags.length > 0 && <Flag className="size-4 text-warning" />}
                          <Button size="icon" variant="outline" disabled={!joinable} onClick={(e) => { e.stopPropagation(); pickupCall(call) }} title={joinable ? t("calls.action.joinCall") : t("calls.action.notLive")}>
                            <Link2 className="size-4" />
                          </Button>
                          <Button size="icon" variant="ghost" className="text-destructive hover:text-destructive"
                            disabled={!call.room || !["ringing", "active"].includes(call.status)}
                            onClick={(e) => { e.stopPropagation(); hangupCall(call) }} title={t("calls.action.hangup")}>
                            <PhoneOff className="size-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-border text-xs text-muted-foreground">
          <span>{total > 0 ? `${rangeStart}-${rangeEnd} ${t("calls.pagination.of")} ${COUNT_FORMATTER.format(total)}` : t("calls.pagination.zero")}</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronLeft className="size-4" /> {t("calls.pagination.prev")}</Button>
            <span className="tabular-nums">{`${t("calls.pagination.page")} ${page} / ${totalPages}`}</span>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>{t("calls.pagination.next")} <ChevronRight className="size-4" /></Button>
          </div>
        </div>
      </div>
    </div>
  )
}
