"use client"

import { useEffect, useRef, useState, useCallback, type ComponentType } from "react"
import Link from "next/link"
import {
  Phone,
  PhoneCall,
  Delete,
  Loader2,
  Wifi,
  WifiOff,
  ExternalLink,
  PhoneIncoming,
  PhoneOutgoing,
  UserRound,
  Save,
  RotateCcw,
  Headphones,
  Radio,
  ShieldCheck,
  Clock3,
  ClipboardList,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { statusStyles, PRIORITY_OPTIONS } from "@/lib/call-format"
import { LiveKitCallSession, type CallSessionSnapshot, type CallSessionStatus } from "@/components/shared/livekit-call-session"
import { normalizeDialNumber } from "@/lib/phone-number"

interface Trunk { id: string; name: string; address: string; numbers: string[] }
interface ActiveCall {
  id: number
  room: string | null
  participantIdentity: string | null
  sipCallId: string | null
  toNumber: string | null
  customerName: string | null
  error: string | null
  disconnectReason: string | null
}
interface RecentCall {
  id: number
  direction: "inbound" | "outbound"
  status: string
  customerName: string | null
  customerPhone: string | null
  fromNumber: string | null
  toNumber: string | null
  createdAt: string
}
interface CallPollRow {
  status?: string
  room?: string | null
  participantIdentity?: string | null
  sipCallId?: string | null
  toNumber?: string | null
  customerName?: string | null
  error?: string | null
  disconnectReason?: string | null
}

const TERMINAL = ["completed", "failed", "no_answer", "busy", "canceled"]
const DISPOSITIONS = ["", "resolved", "follow_up", "callback", "no_answer", "not_interested", "sale", "voicemail"]

function clock(total: number) {
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
}

function audioLabelFor(status: CallSessionStatus) {
  if (status === "connected") return "Audio live"
  if (status === "connecting") return "Joining audio"
  if (status === "reconnecting") return "Reconnecting"
  if (status === "failed") return "Audio failed"
  return "Audio idle"
}

export function DialerView() {
  const [trunks, setTrunks] = useState<Trunk[]>([])
  const [trunkId, setTrunkId] = useState("")
  const [fromNumber, setFromNumber] = useState("")
  const [toNumber, setToNumber] = useState("")
  const [customerName, setCustomerName] = useState("")

  const [call, setCall] = useState<ActiveCall | null>(null)
  const [status, setStatus] = useState<string>("created")
  const [placing, setPlacing] = useState(false)
  const [agentIdentity, setAgentIdentity] = useState("")
  const [roomSessionOpen, setRoomSessionOpen] = useState(false)
  const [sessionSnapshot, setSessionSnapshot] = useState<CallSessionSnapshot | null>(null)
  const [disposition, setDisposition] = useState("")
  const [priority, setPriority] = useState("normal")
  const [notes, setNotes] = useState("")
  const [savingWrap, setSavingWrap] = useState(false)
  const [recent, setRecent] = useState<RecentCall[]>([])

  const pollRef = useRef<number | null>(null)

  const selectedTrunk = trunks.find((t) => t.id === trunkId)
  const ended = TERMINAL.includes(status)
  const canKeepRoomOpen = Boolean(call?.room && agentIdentity && roomSessionOpen)
  const dialValidation = normalizeDialNumber(toNumber)
  const canDial = Boolean(trunkId && dialValidation.ok)

  const loadTrunks = useCallback(async () => {
    try {
      const d = await fetch("/api/trunks").then((r) => r.json())
      const out = (d.outbound || []) as Trunk[]
      setTrunks(out)
      setTrunkId((cur) => cur || out[0]?.id || "")
    } catch { /* ignore */ }
  }, [])

  const loadRecent = useCallback(async () => {
    try {
      const d = await fetch("/api/calls?pageSize=8").then((r) => r.json())
      setRecent((d.calls || []) as RecentCall[])
    } catch { /* ignore */ }
  }, [])

  useEffect(() => { loadTrunks(); loadRecent() }, [loadTrunks, loadRecent])

  // Default caller ID to the first number on the chosen trunk.
  useEffect(() => {
    if (selectedTrunk && selectedTrunk.numbers.length && !selectedTrunk.numbers.includes(fromNumber)) {
      setFromNumber(selectedTrunk.numbers[0])
    }
  }, [selectedTrunk]) // eslint-disable-line react-hooks/exhaustive-deps

  const stopPolling = useCallback(() => {
    if (pollRef.current) { window.clearInterval(pollRef.current); pollRef.current = null }
  }, [])

  // Tear everything down on unmount.
  useEffect(() => () => { stopPolling() }, [stopPolling])

  const pollStatus = useCallback((id: number) => {
    stopPolling()
    pollRef.current = window.setInterval(async () => {
      try {
        const d = await fetch(`/api/calls/${id}`).then((r) => r.json())
        const next = d.call as CallPollRow | undefined
        if (next) {
          if (next.status) setStatus(next.status)
          if (next.room) setRoomSessionOpen(true)
          setCall((current) => {
            if (!current || current.id !== id) return current
            return {
              ...current,
              room: next.room ?? current.room,
              participantIdentity: next.participantIdentity ?? current.participantIdentity,
              sipCallId: next.sipCallId ?? current.sipCallId,
              toNumber: next.toNumber ?? current.toNumber,
              customerName: next.customerName ?? current.customerName,
              error: next.error ?? current.error,
              disconnectReason: next.disconnectReason ?? current.disconnectReason,
            }
          })
          if (next.status && TERMINAL.includes(next.status)) stopPolling()
        }
      } catch { /* ignore */ }
    }, 3000)
  }, [stopPolling])

  async function placeCall() {
    if (!trunkId) return toast.error("Select an outbound trunk")
    const normalized = normalizeDialNumber(toNumber)
    if (!normalized.ok) return toast.error(normalized.error)
    setPlacing(true)
    setSessionSnapshot(null)
    setStatus("created")
    setDisposition(""); setPriority("normal"); setNotes("")
    try {
      const res = await fetch("/api/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          trunkId,
          toNumber: normalized.value,
          customerName: customerName.trim() || undefined,
          fromNumber: fromNumber.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      const placed: ActiveCall = {
        id: data.call.id,
        room: data.call.room ?? data.participant?.roomName ?? null,
        participantIdentity: data.call.participantIdentity ?? null,
        sipCallId: data.participant?.sipCallId ?? data.call.sipCallId ?? null,
        toNumber: data.call.toNumber ?? normalized.value,
        customerName: customerName.trim() || null,
        error: data.call.error ?? null,
        disconnectReason: data.call.disconnectReason ?? null,
      }
      setToNumber(normalized.value)
      setCall(placed)
      setAgentIdentity(`agent-${placed.id}-${Date.now()}`)
      setRoomSessionOpen(Boolean(placed.room))
      setStatus(data.call.status || "ringing")
      toast.success(`Dialing ${placed.toNumber}`)
      pollStatus(placed.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to place call")
    } finally {
      setPlacing(false)
    }
  }

  async function hangup() {
    if (!call) return
    try {
      await fetch(`/api/calls/${call.id}/hangup`, { method: "POST" })
    } catch { /* ignore */ }
    stopPolling()
    setRoomSessionOpen(false)
    setStatus("completed")
    toast.success("Call ended")
  }

  async function saveAndClose() {
    if (!call) return
    setSavingWrap(true)
    try {
      if (disposition || notes.trim() || priority !== "normal") {
        await fetch(`/api/calls/${call.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            disposition: disposition || undefined,
            priority,
            notes: notes.trim() || undefined,
            customerName: customerName.trim() || undefined,
          }),
        })
      }
      toast.success("Call saved")
      resetDialer()
      loadRecent()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save")
    } finally {
      setSavingWrap(false)
    }
  }

  function resetDialer() {
    stopPolling()
    setCall(null)
    setStatus("created")
    setAgentIdentity("")
    setRoomSessionOpen(false)
    setSessionSnapshot(null)
    setToNumber("")
    setCustomerName("")
    setNotes("")
    setDisposition("")
    setPriority("normal")
  }

  function press(key: string) {
    setToNumber((n) => (n + key).slice(0, 20))
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Agent Dialer" description="A browser softphone for outbound calling, live room monitoring, and call wrap-up." />

      <AgentStrip
        trunkName={selectedTrunk?.name || selectedTrunk?.id || "No trunk"}
        fromNumber={fromNumber || selectedTrunk?.numbers[0] || "Trunk default"}
        callStatus={call ? status : "ready"}
        sessionStatus={sessionSnapshot?.status || "idle"}
        participantCount={sessionSnapshot?.participants.length || 0}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Main: dialpad or live console */}
        <div className="lg:col-span-2">
          {!call ? (
            <Dialpad
              toNumber={toNumber}
              setToNumber={setToNumber}
              customerName={customerName}
              setCustomerName={setCustomerName}
              onPress={press}
              onCall={placeCall}
              placing={placing}
              canCall={canDial}
              lineName={selectedTrunk?.name || selectedTrunk?.id || "Select trunk"}
              fromNumber={fromNumber || selectedTrunk?.numbers[0] || "Trunk default"}
            />
          ) : (
            <CallConsole
              call={call}
              status={status}
              ended={ended}
              roomSessionOpen={canKeepRoomOpen}
              onHangup={hangup}
              agentIdentity={agentIdentity}
              sessionSnapshot={sessionSnapshot}
              onSessionChange={setSessionSnapshot}
              disposition={disposition}
              setDisposition={setDisposition}
              priority={priority}
              setPriority={setPriority}
              notes={notes}
              setNotes={setNotes}
              onSave={saveAndClose}
              onReset={resetDialer}
              saving={savingWrap}
              customerName={customerName}
              setCustomerName={setCustomerName}
            />
          )}
        </div>

        {/* Side: setup + recent */}
        <div className="space-y-4">
          <section className="rounded-xl bg-card p-4 ring-1 ring-border">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2">
                <div className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/20">
                  <Radio className="size-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold">Line routing</div>
                  <div className="text-[11px] text-muted-foreground">Outbound trunk and caller ID</div>
                </div>
              </div>
              <Badge variant="outline">{trunks.length}</Badge>
            </div>

            <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Outbound trunk</Label>
              {trunks.length === 0 ? (
                <p className="text-xs text-muted-foreground">No outbound trunks. <Link href="/trunks" className="text-primary hover:underline">Create one</Link></p>
              ) : (
                <Select value={trunkId} onValueChange={setTrunkId}>
                  <SelectTrigger><SelectValue placeholder="Select trunk" /></SelectTrigger>
                  <SelectContent>{trunks.map((tr) => <SelectItem key={tr.id} value={tr.id}>{tr.name || tr.id}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Caller ID (from)</Label>
              {selectedTrunk && selectedTrunk.numbers.length > 0 ? (
                <Select value={fromNumber} onValueChange={setFromNumber}>
                  <SelectTrigger><SelectValue placeholder="Trunk default" /></SelectTrigger>
                  <SelectContent>{selectedTrunk.numbers.map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent>
                </Select>
              ) : (
                <Input value={fromNumber} onChange={(e) => setFromNumber(e.target.value)} placeholder="trunk default" className="font-mono" />
              )}
            </div>
            {selectedTrunk && (
              <div className="rounded-lg bg-accent/35 px-3 py-2 ring-1 ring-border">
                <div className="text-[11px] font-medium text-muted-foreground">Selected trunk</div>
                <div className="truncate text-sm font-semibold">{selectedTrunk.name || selectedTrunk.id}</div>
                <div className="truncate font-mono text-[11px] text-muted-foreground">{selectedTrunk.address}</div>
              </div>
            )}
            </div>
          </section>

          <section className="overflow-hidden rounded-xl bg-card ring-1 ring-border">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="inline-flex items-center gap-2">
                <Clock3 className="size-4 text-primary" />
                <span className="text-sm font-semibold">Recent calls</span>
              </div>
              <Link href="/calls" className="text-xs text-primary hover:underline">View all</Link>
            </div>
            {recent.length === 0 ? (
              <div className="p-4"><EmptyState icon={Phone} title="No calls yet" description="Calls you place will show here." /></div>
            ) : (
              <ul className="divide-y divide-border">
                {recent.map((c) => (
                  <li key={c.id}>
                    <Link href={`/calls/${c.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-accent/40">
                      <div className={cn("grid size-8 shrink-0 place-items-center rounded-lg ring-1", c.direction === "inbound" ? "bg-chart-2/10 text-chart-2 ring-chart-2/20" : "bg-primary/10 text-primary ring-primary/20")}>
                        {c.direction === "inbound" ? <PhoneIncoming className="size-4" /> : <PhoneOutgoing className="size-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{c.customerName || c.customerPhone || c.toNumber || c.fromNumber || "Unknown"}</div>
                        <div className="truncate font-mono text-[11px] text-muted-foreground">{c.customerPhone || c.toNumber || c.fromNumber || "-"}</div>
                      </div>
                      <span className={cn("text-[10px] font-semibold px-1.5 py-0.5 rounded ring-1", statusStyles[c.status] || statusStyles.created)}>{c.status}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

function AgentStrip({
  trunkName,
  fromNumber,
  callStatus,
  sessionStatus,
  participantCount,
}: {
  trunkName: string
  fromNumber: string
  callStatus: string
  sessionStatus: CallSessionStatus
  participantCount: number
}) {
  const connected = sessionStatus === "connected"

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
      <AgentMetric icon={Headphones} label="Agent" value={connected ? "On call" : "Ready"} tone={connected ? "success" : "default"} />
      <AgentMetric icon={Radio} label="Line" value={trunkName} detail={fromNumber} />
      <AgentMetric icon={ShieldCheck} label="Call state" value={callStatus} tone={TERMINAL.includes(callStatus) ? "muted" : "default"} />
      <AgentMetric icon={Wifi} label="Room" value={audioLabelFor(sessionStatus)} detail={`${participantCount} participants`} tone={connected ? "success" : sessionStatus === "failed" ? "danger" : "muted"} />
    </div>
  )
}

function AgentMetric({
  icon: Icon,
  label,
  value,
  detail,
  tone = "default",
}: {
  icon: ComponentType<{ className?: string }>
  label: string
  value: string
  detail?: string
  tone?: "default" | "success" | "danger" | "muted"
}) {
  const toneClass = tone === "success"
    ? "text-success bg-success/10 ring-success/20"
    : tone === "danger"
      ? "text-destructive bg-destructive/10 ring-destructive/20"
      : tone === "muted"
        ? "text-muted-foreground bg-muted/40 ring-border"
        : "text-primary bg-primary/10 ring-primary/20"

  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl bg-card px-4 py-3 ring-1 ring-border">
      <div className={cn("grid size-9 shrink-0 place-items-center rounded-lg ring-1", toneClass)}>
        <Icon className="size-4" />
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-medium uppercase text-muted-foreground">{label}</div>
        <div className="truncate text-sm font-semibold capitalize">{value}</div>
        {detail && <div className="truncate text-[11px] text-muted-foreground">{detail}</div>}
      </div>
    </div>
  )
}

function Dialpad({
  toNumber,
  setToNumber,
  customerName,
  setCustomerName,
  onPress,
  onCall,
  placing,
  canCall,
  lineName,
  fromNumber,
}: {
  toNumber: string
  setToNumber: (v: string) => void
  customerName: string
  setCustomerName: (v: string) => void
  onPress: (k: string) => void
  onCall: () => void
  placing: boolean
  canCall: boolean
  lineName: string
  fromNumber: string
}) {
  const validation = normalizeDialNumber(toNumber)
  const keys = [
    ["1", ""],
    ["2", "ABC"],
    ["3", "DEF"],
    ["4", "GHI"],
    ["5", "JKL"],
    ["6", "MNO"],
    ["7", "PQRS"],
    ["8", "TUV"],
    ["9", "WXYZ"],
    ["*", ""],
    ["0", "+"],
    ["#", ""],
  ]

  return (
    <section className="overflow-hidden rounded-xl bg-card ring-1 ring-border">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <div className="text-xs font-medium uppercase text-muted-foreground">Outbound console</div>
          <h2 className="text-lg font-semibold tracking-tight">Ready to dial</h2>
        </div>
        <Badge variant="outline" className="gap-1.5">
          <span className={cn("size-2 rounded-full", canCall ? "bg-success" : "bg-muted-foreground/50")} />
          {canCall ? "Ready" : "Waiting"}
        </Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-4 p-5">
          <div className="rounded-xl bg-background/70 p-4 ring-1 ring-border">
            <Label htmlFor="dialer-number" className="text-xs font-medium text-muted-foreground">Number to dial</Label>
            <div className="relative mt-2">
              <Input
                id="dialer-number"
                value={toNumber}
                onChange={(e) => setToNumber(e.target.value)}
                placeholder="+14155550123"
                className="h-16 border-0 bg-transparent px-0 pe-10 text-center font-mono text-3xl shadow-none focus-visible:ring-0"
                onKeyDown={(e) => { if (e.key === "Enter" && canCall) onCall() }}
              />
              {toNumber && (
                <button
                  type="button"
                  onClick={() => setToNumber(toNumber.slice(0, -1))}
                  className="absolute end-0 top-1/2 -translate-y-1/2 rounded-md p-2 text-muted-foreground transition hover:bg-accent hover:text-foreground"
                  aria-label="Backspace"
                >
                  <Delete className="size-5" />
                </button>
              )}
            </div>
            {toNumber.trim() && (
              <div className={cn("mt-2 text-center text-xs", validation.ok ? "text-success" : "text-destructive")}>
                {validation.ok ? `Dialing as ${validation.value}` : validation.error}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="dialer-customer" className="text-xs font-medium">Customer</Label>
              <Input id="dialer-customer" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Customer name" />
            </div>
            <div className="rounded-lg bg-accent/35 px-3 py-2 ring-1 ring-border">
              <div className="text-xs font-medium text-muted-foreground">Using line</div>
              <div className="truncate text-sm font-semibold">{lineName}</div>
              <div className="truncate font-mono text-[11px] text-muted-foreground">{fromNumber}</div>
            </div>
          </div>

          <Button onClick={onCall} disabled={!canCall || placing} size="lg" className="h-14 w-full bg-success text-base text-white hover:bg-success/90">
            {placing ? <Loader2 className="size-5 animate-spin" /> : <PhoneCall className="size-5" />}
            {placing ? "Dialing..." : "Start outbound call"}
          </Button>
        </div>

        <div className="border-t border-border bg-muted/10 p-5 md:border-s md:border-t-0">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-medium uppercase text-muted-foreground">Keypad</span>
            <Phone className="size-4 text-muted-foreground" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {keys.map(([key, sub]) => (
              <button
                key={key}
                type="button"
                onClick={() => onPress(key)}
                className="grid h-14 place-items-center rounded-lg bg-background ring-1 ring-border transition hover:bg-accent active:scale-[0.98]"
              >
                <span className="text-xl font-semibold leading-none">{key}</span>
                <span className="min-h-3 text-[9px] font-medium tracking-widest text-muted-foreground">{sub}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function CallStat({
  icon: Icon,
  label,
  value,
  tone = "default",
}: {
  icon: ComponentType<{ className?: string }>
  label: string
  value: string
  tone?: "default" | "success" | "danger" | "muted"
}) {
  const toneClass = tone === "success"
    ? "text-success"
    : tone === "danger"
      ? "text-destructive"
      : tone === "muted"
        ? "text-muted-foreground"
        : "text-foreground"

  return (
    <div className="min-w-20 rounded-lg bg-accent/30 px-3 py-2 ring-1 ring-border">
      <div className="flex items-center justify-end gap-1 text-[11px] text-muted-foreground">
        <Icon className="size-3" />
        {label}
      </div>
      <div className={cn("mt-0.5 truncate text-sm font-semibold tabular-nums", toneClass)}>{value}</div>
    </div>
  )
}

function CallConsole({
  call, status, ended, roomSessionOpen,
  onHangup, agentIdentity, sessionSnapshot, onSessionChange, disposition, setDisposition, priority, setPriority,
  notes, setNotes, onSave, onReset, saving, customerName, setCustomerName,
}: {
  call: ActiveCall; status: string; ended: boolean; roomSessionOpen: boolean
  onHangup: () => void; agentIdentity: string; sessionSnapshot: CallSessionSnapshot | null
  onSessionChange: (snapshot: CallSessionSnapshot) => void
  disposition: string; setDisposition: (v: string) => void; priority: string; setPriority: (v: string) => void
  notes: string; setNotes: (v: string) => void; onSave: () => void; onReset: () => void; saving: boolean
  customerName: string; setCustomerName: (v: string) => void
}) {
  const sessionStatus = sessionSnapshot?.status || "idle"
  const sessionDuration = sessionSnapshot?.duration || 0
  const participantCount = sessionSnapshot?.participants.length || 0
  const audioLabel = audioLabelFor(sessionStatus)
  const callError = call.error || call.disconnectReason || null

  return (
    <div className="space-y-4">
      <section className="rounded-xl bg-card p-5 ring-1 ring-border">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className={cn("grid size-12 shrink-0 place-items-center rounded-xl ring-1", ended ? "bg-muted text-muted-foreground ring-border" : "bg-success/10 text-success ring-success/20")}>
              <UserRound className="size-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-xl font-semibold">{call.customerName || call.toNumber || "Outbound call"}</h2>
                <span className={cn("rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize ring-1", statusStyles[status] || statusStyles.created)}>{status}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span className="font-mono">{call.toNumber || "Unknown number"}</span>
                {call.room && <span className="truncate font-mono text-xs">{call.room}</span>}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-end">
            <CallStat icon={Clock3} label="Duration" value={clock(sessionDuration)} />
            <CallStat icon={sessionStatus === "connected" ? Wifi : WifiOff} label="Audio" value={audioLabel} tone={sessionStatus === "connected" ? "success" : sessionStatus === "failed" ? "danger" : "muted"} />
            <CallStat icon={Headphones} label="People" value={String(participantCount)} />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="rounded-xl bg-card p-5 ring-1 ring-border">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-medium uppercase text-muted-foreground">Voice channel</div>
              <h3 className="text-base font-semibold">Live room connection</h3>
            </div>
            {ended ? (
              <Button size="sm" variant="outline" onClick={onReset}>
                <RotateCcw className="size-4" />
                New call
              </Button>
            ) : (
              <Badge variant="outline" className="capitalize">{audioLabel}</Badge>
            )}
          </div>

          {callError && (
            <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {callError}
            </div>
          )}

          {call.room && agentIdentity && roomSessionOpen ? (
            <LiveKitCallSession
              roomName={call.room}
              identity={agentIdentity}
              displayName="Agent"
              enabled={roomSessionOpen}
              connectKey={call.id}
              initialMicEnabled
              compact
              variant="embedded"
              title="Agent audio"
              subtitle={call.room}
              statusLabel={status}
              onSessionChange={onSessionChange}
              onHangup={ended ? undefined : onHangup}
            />
          ) : ended ? (
            <div className="grid min-h-44 place-items-center rounded-lg border border-dashed border-border text-center">
              <div>
                <div className="mx-auto grid size-10 place-items-center rounded-lg bg-muted text-muted-foreground">
                  <Phone className="size-4" />
                </div>
                <div className="mt-2 text-sm font-medium">Call ended</div>
                <div className="text-xs text-muted-foreground">Complete wrap-up or start a new call.</div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-3 text-sm text-warning">
              No LiveKit room was returned for this call yet. Dialer will keep polling for call metadata.
            </div>
          )}
        </section>

        <section className="rounded-xl bg-card p-5 ring-1 ring-border">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2">
              <ClipboardList className="size-4 text-primary" />
              <span className="text-sm font-semibold">{ended ? "Wrap-up" : "Live notes"}</span>
            </div>
            <Link href={`/calls/${call.id}`} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              CRM <ExternalLink className="size-3" />
            </Link>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Customer</Label>
              <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Customer name" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Disposition</Label>
                <Select value={disposition || "none"} onValueChange={(v) => setDisposition(v === "none" ? "" : v)}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    {DISPOSITIONS.map((d) => <SelectItem key={d || "none"} value={d || "none"}>{d ? d.replace(/_/g, " ") : "-"}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Priority</Label>
                <Select value={priority} onValueChange={setPriority}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{PRIORITY_OPTIONS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes captured during the call" className="min-h-32" />
            <div className="flex justify-end gap-2">
              {ended && <Button variant="ghost" onClick={onReset}>Discard</Button>}
              <Button onClick={onSave} disabled={saving}>
                <Save className="size-4" />
                {saving ? "Saving..." : ended ? "Save & close" : "Save notes"}
              </Button>
            </div>
            {roomSessionOpen && <p className="text-center text-[11px] text-muted-foreground">Saving notes keeps the room connected. Use hang up or leave to finish.</p>}
          </div>
        </section>
      </div>
    </div>
  )
}
