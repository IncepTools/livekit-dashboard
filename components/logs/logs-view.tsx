"use client"

import { Fragment, useEffect, useState, useCallback } from "react"
import { Download, Search, Trash2, Filter, ChevronLeft, ChevronRight, ChevronDown, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import { TableSkeletonRows } from "@/components/ui/table-skeleton"
import { ScrollText } from "lucide-react"
import { useI18n } from "@/lib/i18n"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

interface EventRow {
  id: string
  ts: number
  source: string
  level: "info" | "warn" | "error"
  event: string
  room: string | null
  participant: string | null
  callId: string | null
  sipCallId: string | null
  message: string | null
  raw: unknown
}

interface Facets {
  rooms: string[]
  eventTypes: string[]
  sources: string[]
}

const levelStyles: Record<string, string> = {
  info: "text-chart-2 bg-chart-2/10 ring-chart-2/20",
  warn: "text-warning bg-warning/10 ring-warning/20",
  error: "text-destructive bg-destructive/10 ring-destructive/20",
}

export function LogsView() {
  const { t } = useI18n()
  const [events, setEvents] = useState<EventRow[]>([])
  const [facets, setFacets] = useState<Facets>({ rooms: [], eventTypes: [], sources: [] })
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)

  const [q, setQ] = useState("")
  const [debouncedQ, setDebouncedQ] = useState("")
  const [level, setLevel] = useState("all")
  const [source, setSource] = useState("all")
  const [room, setRoom] = useState("all")
  const [type, setType] = useState("all")
  const [autoRefresh, setAutoRefresh] = useState(true)

  // Debounce the search box.
  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(q), 350)
    return () => clearTimeout(id)
  }, [q])

  // Reset to page 1 whenever a filter changes.
  useEffect(() => {
    setPage(1)
  }, [debouncedQ, level, source, room, type, pageSize])

  const buildParams = useCallback(() => {
    const p = new URLSearchParams()
    p.set("page", String(page))
    p.set("pageSize", String(pageSize))
    if (level !== "all") p.set("level", level)
    if (source !== "all") p.set("source", source)
    if (room !== "all") p.set("room", room)
    if (type !== "all") p.set("type", type)
    if (debouncedQ) p.set("q", debouncedQ)
    return p
  }, [page, pageSize, level, source, room, type, debouncedQ])

  const fetchEvents = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true)
    try {
      const res = await fetch(`/api/events?${buildParams()}`)
      if (res.ok) {
        const data = await res.json()
        setEvents(data.events || [])
        setTotal(data.total || 0)
        setTotalPages(data.totalPages || 1)
        if (data.filters) setFacets(data.filters)
        setError(null)
      } else {
        const data = await res.json().catch(() => ({}))
        const message = data.error || `HTTP ${res.status}`
        setEvents([])
        setTotal(0)
        setTotalPages(1)
        setError(message)
      }
    } catch (err) {
      console.error("Failed to fetch events:", err)
      setError(err instanceof Error ? err.message : "Failed to fetch events")
    } finally {
      setLoading(false)
    }
  }, [buildParams])

  useEffect(() => {
    fetchEvents(true)
  }, [fetchEvents])

  // Auto-refresh only when viewing the newest page (so older pages stay stable).
  useEffect(() => {
    if (!autoRefresh || page !== 1) return
    const id = setInterval(() => fetchEvents(false), 4000)
    return () => clearInterval(id)
  }, [autoRefresh, page, fetchEvents])

  async function clearLogs() {
    if (!confirm("Delete all stored events? This cannot be undone.")) return
    try {
      const res = await fetch("/api/events", { method: "DELETE" })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      toast.success("Events cleared")
      setExpanded(null)
      fetchEvents(true)
    } catch {
      toast.error("Failed to clear events")
    }
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(events, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `livekit-events-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const activeFilters = level !== "all" || source !== "all" || room !== "all" || type !== "all" || debouncedQ
  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1
  const rangeEnd = Math.min(total, page * pageSize)

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("logs.title") || "Webhook Events"}
        description="Persisted LiveKit & SIP webhook events — newest first"
        actions={
          <>
            <div className="flex items-center gap-2 text-xs text-muted-foreground me-1">
              <RefreshCw className={cn("size-3.5", autoRefresh && page === 1 && "animate-spin-slow")} />
              Auto
              <Switch checked={autoRefresh} onCheckedChange={setAutoRefresh} />
            </div>
            <Button variant="outline" size="sm" onClick={() => fetchEvents(true)}><RefreshCw className="size-4" /> Refresh</Button>
            <Button variant="outline" size="sm" onClick={exportJson}><Download className="size-4" /> JSON</Button>
            <Button variant="outline" size="sm" onClick={clearLogs}><Trash2 className="size-4" /> Clear</Button>
          </>
        }
      />

      {/* Filter toolbar */}
      <div className="rounded-2xl bg-card ring-1 ring-border p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="size-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search event, room, participant, message..." className="ps-9" />
        </div>
        <Select value={level} onValueChange={setLevel}>
          <SelectTrigger className="w-32"><SelectValue placeholder="Level" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All levels</SelectItem>
            <SelectItem value="info">info</SelectItem>
            <SelectItem value="warn">warn</SelectItem>
            <SelectItem value="error">error</SelectItem>
          </SelectContent>
        </Select>
        {facets.sources.length > 0 && (
          <Select value={source} onValueChange={setSource}>
            <SelectTrigger className="w-32"><SelectValue placeholder="Source" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sources</SelectItem>
              {facets.sources.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        {facets.rooms.length > 0 && (
          <Select value={room} onValueChange={setRoom}>
            <SelectTrigger className="w-40"><Filter className="size-4 me-1" /><SelectValue placeholder="Room" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All rooms</SelectItem>
              {facets.rooms.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        {facets.eventTypes.length > 0 && (
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="w-44"><SelectValue placeholder="Event" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All events</SelectItem>
              {facets.eventTypes.map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
          <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[25, 50, 100, 200].map((n) => <SelectItem key={n} value={String(n)}>{n} / page</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="rounded-2xl bg-card ring-1 ring-border overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent border-border">
                <TableHead className="w-8" />
                <TableHead className="w-44">Time</TableHead>
                <TableHead className="w-20">Level</TableHead>
                <TableHead className="w-20">Source</TableHead>
                <TableHead>Event</TableHead>
                <TableHead>Room</TableHead>
                <TableHead>Participant</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableSkeletonRows rows={8} cols={7} />
              ) : events.length === 0 ? (
                <TableRow className="hover:bg-transparent"><TableCell colSpan={7} className="p-0">
                  <EmptyState
                    icon={ScrollText}
                    title={activeFilters ? "No events match the filters" : "No events yet"}
                    description={activeFilters ? "Try clearing or widening the filters above." : "Point your LiveKit project's webhooks at /api/webhooks/livekit to start streaming events here."}
                  />
                </TableCell></TableRow>
              ) : (
                events.map((e) => {
                  const open = expanded === e.id
                  return (
                    <Fragment key={e.id}>
                      <TableRow className="border-border cursor-pointer" onClick={() => setExpanded(open ? null : e.id)}>
                        <TableCell><ChevronDown className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} /></TableCell>
                        <TableCell className="text-xs font-mono text-muted-foreground tabular-nums whitespace-nowrap">{new Date(e.ts * 1000).toLocaleString()}</TableCell>
                        <TableCell><span className={cn("text-[11px] font-semibold uppercase px-2 py-0.5 rounded-md ring-1", levelStyles[e.level])}>{e.level}</span></TableCell>
                        <TableCell><span className="text-[11px] text-muted-foreground bg-accent ring-1 ring-border px-1.5 py-0.5 rounded-md">{e.source}</span></TableCell>
                        <TableCell className="text-sm font-medium">{e.event}</TableCell>
                        <TableCell className="text-sm font-mono text-primary truncate max-w-[160px]">{e.room || "—"}</TableCell>
                        <TableCell className="text-sm font-mono text-muted-foreground truncate max-w-[160px]">{e.participant || "—"}</TableCell>
                      </TableRow>
                      {open && (
                        <TableRow key={`${e.id}-raw`} className="border-border bg-background/50 hover:bg-background/50">
                          <TableCell />
                          <TableCell colSpan={6} className="py-3">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3 text-xs">
                              {e.callId && <Meta label="Call ID" value={e.callId} />}
                              {e.sipCallId && <Meta label="SIP Call ID" value={e.sipCallId} />}
                              {e.message && <Meta label="Message" value={e.message} />}
                              <Meta label="Event ID" value={e.id} />
                            </div>
                            <pre className="text-[11px] font-mono bg-muted/50 ring-1 ring-border rounded-lg p-3 overflow-x-auto max-h-72">{JSON.stringify(e.raw ?? {}, null, 2)}</pre>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination footer */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-border text-xs text-muted-foreground">
          <span>{total > 0 ? `${rangeStart}–${rangeEnd} of ${total}` : "0 events"}</span>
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

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-muted-foreground">{label}</div>
      <div className="font-mono truncate">{value}</div>
    </div>
  )
}
