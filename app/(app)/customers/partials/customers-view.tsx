"use client"

import { useEffect, useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import { ChevronLeft, ChevronRight, PhoneIncoming, PhoneOutgoing, Search, Users, WalletCards, AlertTriangle, UserRound, ArrowUpRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import { TableSkeletonRows } from "@/components/ui/table-skeleton"
import { Badge } from "@/components/ui/badge"
import { fmtMoney, fmtDuration, fmtRelative } from "@/lib/call-format"
import { useI18n } from "@/lib/i18n"
import type { CustomerRow } from "../customers.types"
import { SORTS, PAGE_SIZE, SEARCH_DEBOUNCE_MS } from "../customers.constants"
import { MiniMetric } from "./mini-metric"

export function CustomersView() {
  const { t } = useI18n()
  const router = useRouter()
  const [customers, setCustomers] = useState<CustomerRow[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(PAGE_SIZE)
  const [sort, setSort] = useState("recent")
  const [q, setQ] = useState("")
  const [debouncedQ, setDebouncedQ] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(q), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(id)
  }, [q])
  useEffect(() => { setPage(1) }, [debouncedQ, sort])

  const fetchCustomers = useCallback(async (spinner = false) => {
    if (spinner) setLoading(true)
    try {
      const p = new URLSearchParams({ page: String(page), pageSize: String(pageSize), sort })
      if (debouncedQ) p.set("q", debouncedQ)
      const res = await fetch(`/api/customers?${p}`)
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setCustomers((data.customers || []) as CustomerRow[])
        setTotal(data.total || 0)
        setTotalPages(data.totalPages || 1)
        setError(null)
      } else {
        setCustomers([]); setTotal(0); setTotalPages(1)
        setError(data.error || `HTTP ${res.status}`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("customers.error.fetch"))
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, sort, debouncedQ, t])

  useEffect(() => { fetchCustomers(true) }, [fetchCustomers])

  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1
  const rangeEnd = Math.min(total, page * pageSize)
  const totalSpend = customers.reduce((s, c) => s + c.costSum, 0)
  const totalCalls = customers.reduce((s, c) => s + c.calls, 0)

  function openCustomer(c: CustomerRow) {
    if (c.phone) router.push(`/calls?q=${encodeURIComponent(c.phone)}`)
  }

  return (
    <div className="space-y-5">
      <PageHeader title={t("customers.title")} description={t("customers.subtitle")} />

      <div className="grid grid-cols-2 xl:grid-cols-3 gap-3">
        <MiniMetric icon={Users} label={t("customers.metric.customers")} value={total.toLocaleString()} detail={t("customers.metric.uniqueNumbers")} />
        <MiniMetric icon={PhoneOutgoing} label={t("customers.metric.calls")} value={totalCalls.toLocaleString()} detail={t("customers.metric.acrossShown")} />
        <MiniMetric icon={WalletCards} label={t("customers.metric.spend")} value={fmtMoney(totalSpend, "USD")} detail={t("customers.metric.acrossShown")} />
      </div>

      <div className="rounded-xl bg-card ring-1 ring-border p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="size-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("customers.search.placeholder")} className="ps-9" />
        </div>
        <Select value={sort} onValueChange={setSort}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>{SORTS.map(([v, labelKey]) => <SelectItem key={v} value={v}>{t(labelKey)}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      {error && <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}

      <div className="rounded-xl bg-card ring-1 ring-border overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent border-border">
                <TableHead>{t("customers.table.customer")}</TableHead>
                <TableHead>{t("customers.table.company")}</TableHead>
                <TableHead className="text-end">{t("customers.table.calls")}</TableHead>
                <TableHead>{t("customers.table.direction")}</TableHead>
                <TableHead className="text-end">{t("customers.table.totalSpend")}</TableHead>
                <TableHead className="text-end">{t("customers.table.talkTime")}</TableHead>
                <TableHead>{t("customers.table.lastContact")}</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableSkeletonRows rows={10} cols={8} />
              ) : customers.length === 0 ? (
                <TableRow className="hover:bg-transparent"><TableCell colSpan={8} className="p-0">
                  <EmptyState icon={AlertTriangle} title={t("customers.empty.title")} description={t("customers.empty.description")} />
                </TableCell></TableRow>
              ) : (
                customers.map((c) => (
                  <TableRow key={c.phone || c.email || c.name} className="border-border cursor-pointer" onClick={() => openCustomer(c)}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <div className="size-8 rounded-lg bg-primary/10 ring-1 ring-primary/20 grid place-items-center shrink-0">
                          <UserRound className="size-4 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate max-w-[200px]">{c.name || c.phone || t("customers.row.unknown")}</div>
                          <div className="text-[11px] text-muted-foreground font-mono truncate max-w-[200px]">{c.phone || c.email || "-"}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground truncate max-w-[160px]">{c.company || "-"}</TableCell>
                    <TableCell className="text-end">
                      <span className="text-sm font-semibold tabular-nums">{c.calls}</span>
                      {c.negative > 0 && <Badge variant="outline" className="ms-2 border-destructive/40 text-destructive text-[10px]">{c.negative} {t("customers.table.negSuffix")}</Badge>}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1"><PhoneIncoming className="size-3 text-chart-2" />{c.inbound}</span>
                        <span className="inline-flex items-center gap-1"><PhoneOutgoing className="size-3 text-primary" />{c.outbound}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-end text-sm tabular-nums">{fmtMoney(c.costSum, "USD")}</TableCell>
                    <TableCell className="text-end text-sm tabular-nums">{fmtDuration(c.durationSum)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground whitespace-nowrap">{fmtRelative(c.lastCallAt)}</TableCell>
                    <TableCell className="text-end"><ArrowUpRight className="size-4 text-muted-foreground inline" /></TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-border text-xs text-muted-foreground">
          <span>{total > 0 ? `${rangeStart}-${rangeEnd} ${t("customers.pagination.of")} ${total.toLocaleString()}` : `0 ${t("customers.pagination.customers")}`}</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronLeft className="size-4" /> {t("customers.pagination.prev")}</Button>
            <span className="tabular-nums">{t("customers.pagination.page")} {page} / {totalPages}</span>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>{t("customers.pagination.next")} <ChevronRight className="size-4" /></Button>
          </div>
        </div>
      </div>
    </div>
  )
}
