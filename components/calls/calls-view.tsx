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
import { cn } from "@/lib/utils"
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
  fmtMoney,
  fmtRelative,
  fmtDate,
  totalCost,
  currencyFor,
  labelsFrom,
  customerLabel,
  customerPhone,
} from "@/lib/call-format"

const SORT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "createdAt:DESC", label: "Newest first" },
  { value: "createdAt:ASC", label: "Oldest first" },
  { value: "durationSec:DESC", label: "Longest duration" },
  { value: "costTotal:DESC", label: "Highest cost" },
  { value: "startedAt:DESC", label: "Recently started" },
]

const COUNT_FORMATTER = new Intl.NumberFormat("en-US")
const EMPTY_STATS: CallStats = { total: 0, costSum: 0, avgDurationSec: 0, durationSumSec: 0, live: 0, statusCounts: {}, directionCounts: {} }

export function CallsView() {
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
      setError(err instanceof Error ? err.message : "Failed to fetch calls")
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, direction, status, priority, sentiment, agent, campaign, queue, from, to, sort, debouncedQ])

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
    if (!confirm("Hang up this call?")) return
    try {
      const res = await fetch(`/api/calls/${call.id}/hangup`, { method: "POST" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      toast.success("Call hung up")
      await fetchCalls(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to hang up")
    }
  }

  const completed = (stats.statusCounts.completed ?? 0)

  return (
    <div className="space-y-5">
      <PageHeader
        title="Calls CRM"
        description="Every inbound & outbound call with conversation intelligence, per-message AI cost, QA and follow-up workflow"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => fetchCalls(true)}><RefreshCw className="size-4" /> Refresh</Button>
            <Button size="sm" asChild><Link href="/dialer"><Plus className="size-4" /> New call</Link></Button>
          </>
        }
      />

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <MiniMetric icon={Phone} label="Total calls" value={COUNT_FORMATTER.format(stats.total)} detail={`${stats.directionCounts.inbound ?? 0} in · ${stats.directionCounts.outbound ?? 0} out`} />
        <MiniMetric icon={Activity} label="Live now" value={String(stats.live)} detail="ringing or active" tone={stats.live > 0 ? "live" : "default"} />
        <MiniMetric icon={CheckCircle2} label="Completed" value={COUNT_FORMATTER.format(completed)} detail={`avg ${fmtDuration(stats.avgDurationSec)}`} />
        <MiniMetric icon={WalletCards} label="Total spend" value={fmtMoney(stats.costSum, "USD")} detail="STT + LLM + TTS, filtered" />
      </div>

      <div className="rounded-xl bg-card ring-1 ring-border p-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="size-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customer, number, agent, queue, campaign, room, SIP id..." className="ps-9" />
          </div>
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>{SORT_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
          </Select>
          {filtersActive && (
            <Button variant="ghost" size="sm" onClick={resetFilters}><X className="size-4" /> Clear</Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect value={direction} onChange={setDirection} placeholder="Direction" options={[["all", "All directions"], ["inbound", "Inbound"], ["outbound", "Outbound"]]} />
          <FilterSelect value={status} onChange={setStatus} placeholder="Status" options={[["all", "All statuses"], ...STATUS_OPTIONS.map((s) => [s, s] as [string, string])]} />
          <FilterSelect value={priority} onChange={setPriority} placeholder="Priority" options={[["all", "All priorities"], ...PRIORITY_OPTIONS.map((s) => [s, s] as [string, string])]} />
          <FilterSelect value={sentiment} onChange={setSentiment} placeholder="Sentiment" options={[["all", "All sentiment"], ...SENTIMENT_OPTIONS.map((s) => [s, s] as [string, string])]} />
          {facets.agents.length > 0 && <FilterSelect value={agent} onChange={setAgent} placeholder="Agent" options={[["all", "All agents"], ...facets.agents.map((s) => [s, s] as [string, string])]} />}
          {facets.campaigns.length > 0 && <FilterSelect value={campaign} onChange={setCampaign} placeholder="Campaign" options={[["all", "All campaigns"], ...facets.campaigns.map((s) => [s, s] as [string, string])]} />}
          {facets.queues.length > 0 && <FilterSelect value={queue} onChange={setQueue} placeholder="Queue" options={[["all", "All queues"], ...facets.queues.map((s) => [s, s] as [string, string])]} />}
          <div className="flex items-center gap-1.5">
            <Clock className="size-4 text-muted-foreground" />
            <Input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} className="w-[200px]" title="From" />
            <span className="text-muted-foreground text-xs">→</span>
            <Input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} className="w-[200px]" title="To" />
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
                <TableHead className="w-36">Time</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Agent / Queue</TableHead>
                <TableHead>Campaign</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Sentiment</TableHead>
                <TableHead className="text-end">Cost</TableHead>
                <TableHead className="text-end">Duration</TableHead>
                <TableHead className="w-[112px] text-end">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableSkeletonRows rows={10} cols={10} />
              ) : calls.length === 0 ? (
                <TableRow className="hover:bg-transparent"><TableCell colSpan={10} className="p-0">
                  <EmptyState icon={PhoneOutgoing} title="No calls match" description="Outbound attempts, inbound SIP calls, and webhook-created conversations appear here." />
                </TableCell></TableRow>
              ) : (
                calls.map((call) => {
                  const flags = labelsFrom(call.flags)
                  const phone = customerPhone(call)
                  const joinable = Boolean(call.room) && ["ringing", "active"].includes(call.status)
                  return (
                    <TableRow key={call.id} className="border-border cursor-pointer" onClick={() => router.push(`/calls/${call.id}`)}>
                      <TableCell className="whitespace-nowrap">
                        <div className="text-xs font-medium">{fmtRelative(call.createdAt)}</div>
                        <div className="text-[10px] text-muted-foreground font-mono" title={fmtDate(call.createdAt)}>#{call.id}</div>
                      </TableCell>
                      <TableCell>
                        <div className="min-w-[170px]">
                          <div className="flex items-center gap-2 text-sm font-medium">
                            {call.direction === "inbound" ? <PhoneIncoming className="size-3.5 text-chart-2 shrink-0" /> : <PhoneOutgoing className="size-3.5 text-primary shrink-0" />}
                            <span className="truncate max-w-[200px]">{customerLabel(call)}</span>
                          </div>
                          <div className="text-[11px] text-muted-foreground font-mono truncate max-w-[220px]">{phone || call.sipCallId || "-"}</div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm truncate max-w-[160px]">{call.agentName || call.participantIdentity || "-"}</div>
                        <div className="text-[11px] text-muted-foreground truncate max-w-[160px]">{call.queueName || call.room || "-"}</div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground truncate max-w-[140px]">{call.campaignName || "-"}</TableCell>
                      <TableCell><StatusPill value={call.status} styles={statusStyles} title={call.error || call.disconnectReason || ""} /></TableCell>
                      <TableCell><StatusPill value={call.priority || "normal"} styles={priorityStyles} /></TableCell>
                      <TableCell><StatusPill value={call.sentiment || "neutral"} styles={sentimentStyles} /></TableCell>
                      <TableCell className="text-end text-sm tabular-nums">{fmtMoney(totalCost(call), currencyFor(call.costs) || call.currency || "USD")}</TableCell>
                      <TableCell className="text-end text-sm tabular-nums">{fmtDuration(call.durationSec)}</TableCell>
                      <TableCell className="text-end">
                        <div className="inline-flex items-center gap-1">
                          {flags.length > 0 && <Flag className="size-4 text-warning" />}
                          <Button size="icon" variant="outline" disabled={!joinable} onClick={(e) => { e.stopPropagation(); pickupCall(call) }} title={joinable ? "Join call" : "Call is not live"}>
                            <Link2 className="size-4" />
                          </Button>
                          <Button size="icon" variant="ghost" className="text-destructive hover:text-destructive"
                            disabled={!call.room || !call.participantIdentity || !["ringing", "active"].includes(call.status)}
                            onClick={(e) => { e.stopPropagation(); hangupCall(call) }} title="Hang up">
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
          <span>{total > 0 ? `${rangeStart}-${rangeEnd} of ${COUNT_FORMATTER.format(total)}` : "0 calls"}</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronLeft className="size-4" /> Prev</Button>
            <span className="tabular-nums">Page {page} / {totalPages}</span>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Next <ChevronRight className="size-4" /></Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function FilterSelect({ value, onChange, placeholder, options }: { value: string; onChange: (v: string) => void; placeholder: string; options: Array<[string, string]> }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-36"><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>{options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
    </Select>
  )
}

function StatusPill({ value, styles, title }: { value: string; styles: Record<string, string>; title?: string }) {
  return (
    <span className={cn("text-[11px] font-semibold px-2 py-0.5 rounded-md ring-1 whitespace-nowrap", styles[value] || styles.normal || styles.created)} title={title}>
      {value}
    </span>
  )
}

function MiniMetric({ icon: Icon, label, value, detail, tone = "default" }: { icon: React.ElementType; label: string; value: string; detail: string; tone?: "default" | "live" }) {
  return (
    <div className="rounded-xl bg-card ring-1 ring-border p-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
        <div className={cn("size-7 rounded-lg grid place-items-center ring-1", tone === "live" ? "bg-success/10 ring-success/20" : "bg-primary/10 ring-primary/20")}>
          <Icon className={cn("size-3.5", tone === "live" ? "text-success" : "text-primary")} />
        </div>
      </div>
      <div className="mt-2 text-xl font-semibold tabular-nums">{value}</div>
      <div className="mt-0.5 text-xs text-muted-foreground">{detail}</div>
    </div>
  )
}
