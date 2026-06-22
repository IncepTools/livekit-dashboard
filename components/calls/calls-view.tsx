"use client"

import { useEffect, useState, useCallback } from "react"
import { Phone, PhoneIncoming, PhoneOutgoing, RefreshCw, Plus, ChevronLeft, ChevronRight, Search, PhoneOff, Link2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import { TableSkeletonRows } from "@/components/ui/table-skeleton"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

interface CallRow {
  id: number
  direction: "inbound" | "outbound"
  status: string
  room: string | null
  participantIdentity: string | null
  sipCallId: string | null
  trunkId: string | null
  fromNumber: string | null
  toNumber: string | null
  durationSec: number | null
  disconnectReason: string | null
  error: string | null
  createdAt: string
  answeredAt: string | null
  endedAt: string | null
}

interface OutboundTrunk { id: string; name: string; address: string; numbers: string[] }

const statusStyles: Record<string, string> = {
  created: "text-muted-foreground bg-muted ring-border",
  ringing: "text-warning bg-warning/10 ring-warning/20",
  active: "text-success bg-success/10 ring-success/20",
  completed: "text-chart-2 bg-chart-2/10 ring-chart-2/20",
  failed: "text-destructive bg-destructive/10 ring-destructive/20",
  no_answer: "text-destructive bg-destructive/10 ring-destructive/20",
  busy: "text-destructive bg-destructive/10 ring-destructive/20",
  canceled: "text-muted-foreground bg-muted ring-border",
}

function fmtDuration(sec: number | null): string {
  if (!sec || sec <= 0) return "—"
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return m > 0 ? `${m}m ${s}s` : `${s}s`
}

export function CallsView() {
  const [calls, setCalls] = useState<CallRow[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(50)
  const [direction, setDirection] = useState("all")
  const [status, setStatus] = useState("all")
  const [q, setQ] = useState("")
  const [debouncedQ, setDebouncedQ] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(q), 350)
    return () => clearTimeout(id)
  }, [q])

  useEffect(() => { setPage(1) }, [direction, status, debouncedQ])

  const fetchCalls = useCallback(async (spinner = false) => {
    if (spinner) setLoading(true)
    try {
      const p = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
      if (direction !== "all") p.set("direction", direction)
      if (status !== "all") p.set("status", status)
      if (debouncedQ) p.set("q", debouncedQ)
      const res = await fetch(`/api/calls?${p}`)
      if (res.ok) {
        const data = await res.json()
        setCalls(data.calls || [])
        setTotal(data.total || 0)
        setTotalPages(data.totalPages || 1)
        setError(null)
      } else {
        const data = await res.json().catch(() => ({}))
        const message = data.error || `HTTP ${res.status}`
        setCalls([])
        setTotal(0)
        setTotalPages(1)
        setError(message)
      }
    } catch (err) {
      console.error("Failed to fetch calls:", err)
      setError(err instanceof Error ? err.message : "Failed to fetch calls")
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, direction, status, debouncedQ])

  useEffect(() => { fetchCalls(true) }, [fetchCalls])
  useEffect(() => {
    if (page !== 1) return
    const id = setInterval(() => fetchCalls(false), 4000)
    return () => clearInterval(id)
  }, [page, fetchCalls])

  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1
  const rangeEnd = Math.min(total, page * pageSize)

  function pickupCall(call: CallRow) {
    if (!call.room) return
    const url = `/join?room=${encodeURIComponent(call.room)}&mic=1&video=0`
    window.open(url, "_blank", "noopener,noreferrer")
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calls"
        description="Inbound & outbound SIP call operations"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => fetchCalls(true)}><RefreshCw className="size-4" /> Refresh</Button>
            <NewOutboundCallDialog onPlaced={() => fetchCalls(true)} />
          </>
        }
      />

      <div className="rounded-2xl bg-card ring-1 ring-border p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="size-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search number, room, SIP call id..." className="ps-9" />
        </div>
        <Select value={direction} onValueChange={setDirection}>
          <SelectTrigger className="w-36"><SelectValue placeholder="Direction" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All directions</SelectItem>
            <SelectItem value="inbound">Inbound</SelectItem>
            <SelectItem value="outbound">Outbound</SelectItem>
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {["created", "ringing", "active", "completed", "failed", "no_answer", "busy", "canceled"].map((s) => (
              <SelectItem key={s} value={s}>{s}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="rounded-2xl bg-card ring-1 ring-border overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent border-border">
                <TableHead className="w-40">Time</TableHead>
                <TableHead>Dir</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>From</TableHead>
                <TableHead>To</TableHead>
                <TableHead>Room</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>SIP Call ID</TableHead>
                <TableHead>Trunk</TableHead>
                <TableHead className="w-[160px] text-end">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableSkeletonRows rows={6} cols={10} />
              ) : calls.length === 0 ? (
                <TableRow className="hover:bg-transparent"><TableCell colSpan={10} className="p-0">
                  <EmptyState icon={PhoneOutgoing} title="No calls yet" description="Place an outbound call, or receive one through an inbound SIP trunk. Calls appear here in real time." />
                </TableCell></TableRow>
              ) : (
                calls.map((c) => (
                  <TableRow key={c.id} className="border-border">
                    <TableCell className="text-xs font-mono text-muted-foreground whitespace-nowrap">{new Date(c.createdAt).toLocaleString()}</TableCell>
                    <TableCell>
                      <span className={cn("inline-flex items-center gap-1 text-xs", c.direction === "inbound" ? "text-chart-2" : "text-primary")}>
                        {c.direction === "inbound" ? <PhoneIncoming className="size-3.5" /> : <PhoneOutgoing className="size-3.5" />}
                        {c.direction}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className={cn("text-[11px] font-semibold px-2 py-0.5 rounded-md ring-1", statusStyles[c.status] || statusStyles.created)} title={c.error || c.disconnectReason || ""}>
                        {c.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm font-mono">{c.fromNumber || "—"}</TableCell>
                    <TableCell className="text-sm font-mono">{c.toNumber || "—"}</TableCell>
                    <TableCell className="text-sm font-mono text-primary truncate max-w-[160px]">{c.room || "—"}</TableCell>
                    <TableCell className="text-sm tabular-nums">{fmtDuration(c.durationSec)}</TableCell>
                    <TableCell className="text-[11px] font-mono text-muted-foreground truncate max-w-[140px]">{c.sipCallId || "—"}</TableCell>
                    <TableCell className="text-[11px] font-mono text-muted-foreground truncate max-w-[120px]">{c.trunkId || "—"}</TableCell>
                    <TableCell className="text-end">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!c.room}
                          onClick={() => pickupCall(c)}
                          title={c.room ? "Join call" : "Room unknown"}
                        >
                          <Link2 className="size-4" /> Pick up
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          disabled={!c.room || !c.participantIdentity || !["ringing", "active"].includes(c.status)}
                          onClick={() => hangupCall(c)}
                          title={!c.room || !c.participantIdentity ? "Not hangup-ready yet" : "Hang up"}
                        >
                          <PhoneOff className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-border text-xs text-muted-foreground">
          <span>{total > 0 ? `${rangeStart}–${rangeEnd} of ${total}` : "0 calls"}</span>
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

function NewOutboundCallDialog({ onPlaced }: { onPlaced: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [trunks, setTrunks] = useState<OutboundTrunk[]>([])
  const [trunkId, setTrunkId] = useState("")
  const [toNumber, setToNumber] = useState("")
  const [roomName, setRoomName] = useState("")
  const [participantName, setParticipantName] = useState("")
  const [fromNumber, setFromNumber] = useState("")

  useEffect(() => {
    if (!open) return
    fetch("/api/trunks").then((r) => r.json()).then((d) => {
      const out = (d.outbound || []) as OutboundTrunk[]
      setTrunks(out)
      if (out.length && !trunkId) setTrunkId(out[0].id)
    }).catch(() => {})
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  async function place() {
    if (!trunkId) return toast.error("Select an outbound trunk")
    if (!toNumber.trim()) return toast.error("Destination number is required")
    setBusy(true)
    try {
      const res = await fetch("/api/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          trunkId,
          toNumber: toNumber.trim(),
          roomName: roomName.trim() || undefined,
          participantName: participantName.trim() || undefined,
          fromNumber: fromNumber.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      toast.success(`Calling ${toNumber} — ${data.participant?.sipCallId || "placed"}`)
      setOpen(false)
      setToNumber(""); setRoomName(""); setParticipantName(""); setFromNumber("")
      onPlaced()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to place call")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Plus className="size-4" /> New outbound call</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><PhoneOutgoing className="size-4" /> Place outbound call</DialogTitle>
          <DialogDescription>Dial a number through an outbound SIP trunk into a LiveKit room.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Outbound trunk">
            {trunks.length === 0 ? (
              <p className="text-xs text-muted-foreground">No outbound trunks. Create one on the SIP Trunks page first.</p>
            ) : (
              <Select value={trunkId} onValueChange={setTrunkId}>
                <SelectTrigger><SelectValue placeholder="Select trunk" /></SelectTrigger>
                <SelectContent>
                  {trunks.map((tr) => <SelectItem key={tr.id} value={tr.id}>{tr.name || tr.id} {tr.address ? `· ${tr.address}` : ""}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </Field>
          <Field label="Destination number"><Input value={toNumber} onChange={(e) => setToNumber(e.target.value)} placeholder="+14155550123" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Room (optional)"><Input value={roomName} onChange={(e) => setRoomName(e.target.value)} placeholder="auto-generated" /></Field>
            <Field label="From number (optional)"><Input value={fromNumber} onChange={(e) => setFromNumber(e.target.value)} placeholder="trunk default" /></Field>
          </div>
          <Field label="Caller name (optional)"><Input value={participantName} onChange={(e) => setParticipantName(e.target.value)} placeholder="Outbound Caller" /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button onClick={place} disabled={busy || trunks.length === 0}><Phone className="size-4" /> {busy ? "Placing…" : "Call"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">{label}</Label>
      {children}
    </div>
  )
}
