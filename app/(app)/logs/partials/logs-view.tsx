"use client"

import { Fragment, useEffect, useState, useCallback } from "react"
import { Download, Search, Trash2, Filter, ChevronLeft, ChevronRight, ChevronDown, RefreshCw, ScrollText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import { TableSkeletonRows } from "@/components/ui/table-skeleton"
import { useI18n } from "@/lib/i18n"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import type { EventRow, Facets } from "../logs.types"
import { levelStyles, LEVEL_OPTIONS, PAGE_SIZE_OPTIONS } from "../logs.constants"
import { buildEventParams, exportEventsJson } from "../logs.utils"
import { EventMeta } from "./event-meta"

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

  const fetchEvents = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true)
    try {
      const params = buildEventParams({ page, pageSize, level, source, room, type, q: debouncedQ })
      const res = await fetch(`/api/events?${params}`)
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
      setError(err instanceof Error ? err.message : t("logs.error.fetchFailed"))
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, level, source, room, type, debouncedQ, t])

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
    if (!confirm(t("logs.clear.confirm"))) return
    try {
      const res = await fetch("/api/events", { method: "DELETE" })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      toast.success(t("logs.clear.success"))
      setExpanded(null)
      fetchEvents(true)
    } catch {
      toast.error(t("logs.clear.failed"))
    }
  }

  function exportJson() {
    exportEventsJson(events)
  }

  const activeFilters = level !== "all" || source !== "all" || room !== "all" || type !== "all" || debouncedQ
  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1
  const rangeEnd = Math.min(total, page * pageSize)

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("logs.page.title")}
        description={t("logs.page.description")}
        actions={
          <>
            <div className="flex items-center gap-2 text-xs text-muted-foreground me-1">
              <RefreshCw className={cn("size-3.5", autoRefresh && page === 1 && "animate-spin-slow")} />
              {t("logs.toolbar.auto")}
              <Switch checked={autoRefresh} onCheckedChange={setAutoRefresh} />
            </div>
            <Button variant="outline" size="sm" onClick={() => fetchEvents(true)}><RefreshCw className="size-4" /> {t("common.refresh")}</Button>
            <Button variant="outline" size="sm" onClick={exportJson}><Download className="size-4" /> {t("logs.json")}</Button>
            <Button variant="outline" size="sm" onClick={clearLogs}><Trash2 className="size-4" /> {t("logs.toolbar.clear")}</Button>
          </>
        }
      />

      {/* Filter toolbar */}
      <div className="rounded-2xl bg-card ring-1 ring-border p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="size-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("logs.toolbar.searchPlaceholder")} className="ps-9" />
        </div>
        <Select value={level} onValueChange={setLevel}>
          <SelectTrigger className="w-32"><SelectValue placeholder={t("logs.level")} /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("logs.filter.allLevels")}</SelectItem>
            {LEVEL_OPTIONS.map((lvl) => <SelectItem key={lvl} value={lvl}>{lvl}</SelectItem>)}
          </SelectContent>
        </Select>
        {facets.sources.length > 0 && (
          <Select value={source} onValueChange={setSource}>
            <SelectTrigger className="w-32"><SelectValue placeholder={t("logs.filter.source")} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("logs.filter.allSources")}</SelectItem>
              {facets.sources.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        {facets.rooms.length > 0 && (
          <Select value={room} onValueChange={setRoom}>
            <SelectTrigger className="w-40"><Filter className="size-4 me-1" /><SelectValue placeholder={t("logs.filter.room")} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("logs.filter.allRooms")}</SelectItem>
              {facets.rooms.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        {facets.eventTypes.length > 0 && (
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="w-44"><SelectValue placeholder={t("logs.filter.event")} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("logs.filter.allEvents")}</SelectItem>
              {facets.eventTypes.map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
          <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
          <SelectContent>
            {PAGE_SIZE_OPTIONS.map((n) => <SelectItem key={n} value={String(n)}>{n} {t("logs.filter.perPage")}</SelectItem>)}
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
                <TableHead className="w-44">{t("logs.column.time")}</TableHead>
                <TableHead className="w-20">{t("logs.column.level")}</TableHead>
                <TableHead className="w-20">{t("logs.column.source")}</TableHead>
                <TableHead>{t("logs.column.event")}</TableHead>
                <TableHead>{t("logs.column.room")}</TableHead>
                <TableHead>{t("logs.column.participant")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableSkeletonRows rows={8} cols={7} />
              ) : events.length === 0 ? (
                <TableRow className="hover:bg-transparent"><TableCell colSpan={7} className="p-0">
                  <EmptyState
                    icon={ScrollText}
                    title={activeFilters ? t("logs.empty.filteredTitle") : t("logs.empty.title")}
                    description={activeFilters ? t("logs.empty.filteredDescription") : t("logs.empty.description")}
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
                              {e.callId && <EventMeta label={t("logs.meta.callId")} value={e.callId} />}
                              {e.sipCallId && <EventMeta label={t("logs.meta.sipCallId")} value={e.sipCallId} />}
                              {e.message && <EventMeta label={t("logs.meta.message")} value={e.message} />}
                              <EventMeta label={t("logs.meta.eventId")} value={e.id} />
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
          <span>{total > 0 ? `${rangeStart}–${rangeEnd} ${t("logs.pagination.of")} ${total}` : `0 ${t("logs.pagination.events")}`}</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronLeft className="size-4" /> {t("logs.pagination.prev")}</Button>
            <span className="tabular-nums">{t("logs.pagination.page")} {page} / {totalPages}</span>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>{t("logs.pagination.next")} <ChevronRight className="size-4" /></Button>
          </div>
        </div>
      </div>
    </div>
  )
}
