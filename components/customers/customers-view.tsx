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

interface CustomerRow {
  phone: string | null
  name: string | null
  company: string | null
  email: string | null
  calls: number
  costSum: number
  durationSum: number
  inbound: number
  outbound: number
  negative: number
  lastCallAt: string | null
  firstCallAt: string | null
}

const SORTS: Array<[string, string]> = [
  ["recent", "Most recent"],
  ["calls", "Most calls"],
  ["cost", "Highest spend"],
]

export function CustomersView() {
  const router = useRouter()
  const [customers, setCustomers] = useState<CustomerRow[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(50)
  const [sort, setSort] = useState("recent")
  const [q, setQ] = useState("")
  const [debouncedQ, setDebouncedQ] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(q), 350)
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
      setError(err instanceof Error ? err.message : "Failed to fetch customers")
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, sort, debouncedQ])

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
      <PageHeader title="Customers" description="Every caller rolled up — call volume, spend, sentiment and last contact at a glance" />

      <div className="grid grid-cols-2 xl:grid-cols-3 gap-3">
        <MiniMetric icon={Users} label="Customers" value={total.toLocaleString()} detail="unique numbers" />
        <MiniMetric icon={PhoneOutgoing} label="Calls (page)" value={totalCalls.toLocaleString()} detail="across shown customers" />
        <MiniMetric icon={WalletCards} label="Spend (page)" value={fmtMoney(totalSpend, "USD")} detail="across shown customers" />
      </div>

      <div className="rounded-xl bg-card ring-1 ring-border p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="size-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, phone, company, email..." className="ps-9" />
        </div>
        <Select value={sort} onValueChange={setSort}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>{SORTS.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      {error && <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}

      <div className="rounded-xl bg-card ring-1 ring-border overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent border-border">
                <TableHead>Customer</TableHead>
                <TableHead>Company</TableHead>
                <TableHead className="text-end">Calls</TableHead>
                <TableHead>Direction</TableHead>
                <TableHead className="text-end">Total spend</TableHead>
                <TableHead className="text-end">Talk time</TableHead>
                <TableHead>Last contact</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableSkeletonRows rows={10} cols={8} />
              ) : customers.length === 0 ? (
                <TableRow className="hover:bg-transparent"><TableCell colSpan={8} className="p-0">
                  <EmptyState icon={AlertTriangle} title="No customers yet" description="Customers appear here once calls have a phone number attached." />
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
                          <div className="text-sm font-medium truncate max-w-[200px]">{c.name || c.phone || "Unknown"}</div>
                          <div className="text-[11px] text-muted-foreground font-mono truncate max-w-[200px]">{c.phone || c.email || "-"}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground truncate max-w-[160px]">{c.company || "-"}</TableCell>
                    <TableCell className="text-end">
                      <span className="text-sm font-semibold tabular-nums">{c.calls}</span>
                      {c.negative > 0 && <Badge variant="outline" className="ms-2 border-destructive/40 text-destructive text-[10px]">{c.negative} neg</Badge>}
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
          <span>{total > 0 ? `${rangeStart}-${rangeEnd} of ${total.toLocaleString()}` : "0 customers"}</span>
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

function MiniMetric({ icon: Icon, label, value, detail }: { icon: React.ElementType; label: string; value: string; detail: string }) {
  return (
    <div className="rounded-xl bg-card ring-1 ring-border p-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
        <div className="size-7 rounded-lg bg-primary/10 ring-1 ring-primary/20 grid place-items-center">
          <Icon className="size-3.5 text-primary" />
        </div>
      </div>
      <div className="mt-2 text-xl font-semibold tabular-nums">{value}</div>
      <div className="mt-0.5 text-xs text-muted-foreground">{detail}</div>
    </div>
  )
}
