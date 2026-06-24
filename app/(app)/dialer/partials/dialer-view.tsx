"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import Link from "next/link"
import { useSession } from "next-auth/react"
import {
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  Radio,
  Clock3,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { statusStyles } from "@/lib/call-format"
import { type CallSessionSnapshot } from "@/components/shared/livekit-call-session"
import { normalizeDialNumber } from "@/lib/phone-number"
import { useI18n } from "@/lib/i18n"
import type { Trunk, ActiveCall, RecentCall, CallPollRow, LiveCall } from "../dialer.types"
import { TERMINAL } from "../dialer.constants"
import { AgentStrip } from "./agent-strip"
import { Dialpad } from "./dialpad"
import { CallConsole } from "./call-console"
import { LiveCalls } from "./live-calls"

export function DialerView() {
  const { t } = useI18n()
  const { data: session } = useSession()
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
  const [live, setLive] = useState<LiveCall[]>([])
  const [joiningId, setJoiningId] = useState<number | null>(null)

  const pollRef = useRef<number | null>(null)
  const livePollRef = useRef<number | null>(null)

  const selectedTrunk = trunks.find((tr) => tr.id === trunkId)
  const ended = TERMINAL.includes(status)
  const canKeepRoomOpen = Boolean(call?.room && agentIdentity && roomSessionOpen)
  const dialValidation = normalizeDialNumber(toNumber)
  const canDial = Boolean(trunkId && dialValidation.ok)
  const mappedAgentIdentity = session?.user?.liveKitIdentity || ""
  const mappedAgentName = session?.user?.name || session?.user?.email || t("dialer.console.agent")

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

  const loadLive = useCallback(async () => {
    try {
      const d = await fetch("/api/calls?live=1&pageSize=20").then((r) => r.json())
      setLive((d.calls || []) as LiveCall[])
    } catch { /* ignore */ }
  }, [])

  useEffect(() => { loadTrunks(); loadRecent() }, [loadTrunks, loadRecent])

  // Keep the live/incoming list fresh so an agent can pick up calls placed
  // elsewhere (inbound or another agent's outbound) without a manual refresh.
  useEffect(() => {
    loadLive()
    livePollRef.current = window.setInterval(loadLive, 4000)
    return () => { if (livePollRef.current) window.clearInterval(livePollRef.current) }
  }, [loadLive])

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
          if (next.status === "active" && next.room) setRoomSessionOpen(true)
          if (next.status && TERMINAL.includes(next.status)) setRoomSessionOpen(false)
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
    if (!trunkId) return toast.error(t("dialer.toast.selectTrunk"))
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
      setAgentIdentity(mappedAgentIdentity || `agent-${placed.id}-${Date.now()}`)
      setRoomSessionOpen(data.call.status === "active" && Boolean(placed.room))
      setStatus(data.call.status || "ringing")
      toast.success(`${t("dialer.toast.dialing")} ${placed.toNumber}`)
      pollStatus(placed.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("dialer.toast.placeFailed"))
    } finally {
      setPlacing(false)
    }
  }

  function joinCall(c: LiveCall) {
    if (!c.room) return
    setJoiningId(c.id)
    setSessionSnapshot(null)
    setDisposition(""); setPriority("normal"); setNotes("")
    const joined: ActiveCall = {
      id: c.id,
      room: c.room,
      participantIdentity: c.participantIdentity,
      sipCallId: c.sipCallId,
      toNumber: c.direction === "inbound" ? c.fromNumber : c.toNumber,
      customerName: c.customerName,
      error: null,
      disconnectReason: null,
    }
    setCall(joined)
    setCustomerName(c.customerName || "")
    setAgentIdentity(mappedAgentIdentity || `agent-${c.id}-${Date.now()}`)
    setStatus(c.status)
    setRoomSessionOpen(true)
    toast.success(t("dialer.toast.joining"))
    pollStatus(c.id)
    setJoiningId(null)
  }

  // Server removed the agent from the room (or the room was deleted) — reflect
  // the cut immediately rather than waiting for the next status poll.
  function handleRemoved() {
    stopPolling()
    setRoomSessionOpen(false)
    setStatus((s) => (TERMINAL.includes(s) ? s : "dropped"))
    toast.warning(t("dialer.toast.callCut"))
    loadRecent(); loadLive()
    if (call) {
      fetch(`/api/calls/${call.id}`)
        .then((r) => r.json())
        .then((d) => { if (d.call?.status) setStatus(d.call.status) })
        .catch(() => { /* ignore */ })
    }
  }

  async function hangup() {
    if (!call) return
    try {
      await fetch(`/api/calls/${call.id}/hangup`, { method: "POST" })
    } catch { /* ignore */ }
    stopPolling()
    setRoomSessionOpen(false)
    setStatus(status === "active" ? "completed" : "canceled")
    toast.success(t("dialer.toast.callEnded"))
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
      toast.success(t("dialer.toast.callSaved"))
      resetDialer()
      loadRecent()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("dialer.toast.saveFailed"))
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
      <PageHeader title={t("dialer.title")} description={t("dialer.subtitle")} />

      <AgentStrip
        trunkName={selectedTrunk?.name || selectedTrunk?.id || t("dialer.line.noTrunk")}
        fromNumber={fromNumber || selectedTrunk?.numbers[0] || t("dialer.line.trunkDefault")}
        callStatus={call ? status : t("dialer.agent.ready")}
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
              lineName={selectedTrunk?.name || selectedTrunk?.id || t("dialer.line.selectTrunk")}
              fromNumber={fromNumber || selectedTrunk?.numbers[0] || t("dialer.line.trunkDefault")}
            />
          ) : (
            <CallConsole
              call={call}
              status={status}
              ended={ended}
              roomSessionOpen={canKeepRoomOpen}
              onHangup={hangup}
              agentIdentity={agentIdentity}
              agentDisplayName={mappedAgentName}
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
              onRemoved={handleRemoved}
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
                  <div className="text-sm font-semibold">{t("dialer.line.routing")}</div>
                  <div className="text-[11px] text-muted-foreground">{t("dialer.line.routingHint")}</div>
                </div>
              </div>
              <Badge variant="outline">{trunks.length}</Badge>
            </div>

            <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">{t("dialer.line.outboundTrunk")}</Label>
              {trunks.length === 0 ? (
                <p className="text-xs text-muted-foreground">{t("dialer.line.noTrunks")} <Link href="/trunks" className="text-primary hover:underline">{t("dialer.line.createOne")}</Link></p>
              ) : (
                <Select value={trunkId} onValueChange={setTrunkId}>
                  <SelectTrigger><SelectValue placeholder={t("dialer.line.selectTrunk")} /></SelectTrigger>
                  <SelectContent>{trunks.map((tr) => <SelectItem key={tr.id} value={tr.id}>{tr.name || tr.id}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">{t("dialer.line.callerId")}</Label>
              {selectedTrunk && selectedTrunk.numbers.length > 0 ? (
                <Select value={fromNumber} onValueChange={setFromNumber}>
                  <SelectTrigger><SelectValue placeholder={t("dialer.line.trunkDefault")} /></SelectTrigger>
                  <SelectContent>{selectedTrunk.numbers.map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent>
                </Select>
              ) : (
                <Input value={fromNumber} onChange={(e) => setFromNumber(e.target.value)} placeholder={t("dialer.line.trunkDefaultPlaceholder")} className="font-mono" />
              )}
            </div>
            {selectedTrunk && (
              <div className="rounded-lg bg-accent/35 px-3 py-2 ring-1 ring-border">
                <div className="text-[11px] font-medium text-muted-foreground">{t("dialer.line.selectedTrunk")}</div>
                <div className="truncate text-sm font-semibold">{selectedTrunk.name || selectedTrunk.id}</div>
                <div className="truncate font-mono text-[11px] text-muted-foreground">{selectedTrunk.address}</div>
              </div>
            )}
            </div>
          </section>

          {!call && <LiveCalls calls={live} joiningId={joiningId} onJoin={joinCall} />}

          <section className="overflow-hidden rounded-xl bg-card ring-1 ring-border">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="inline-flex items-center gap-2">
                <Clock3 className="size-4 text-primary" />
                <span className="text-sm font-semibold">{t("dialer.recent.title")}</span>
              </div>
              <Link href="/calls" className="text-xs text-primary hover:underline">{t("common.viewAll")}</Link>
            </div>
            {recent.length === 0 ? (
              <div className="p-4"><EmptyState icon={Phone} title={t("dialer.recent.empty")} description={t("dialer.recent.emptyHint")} /></div>
            ) : (
              <ul className="divide-y divide-border">
                {recent.map((c) => (
                  <li key={c.id}>
                    <Link href={`/calls/${c.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-accent/40">
                      <div className={cn("grid size-8 shrink-0 place-items-center rounded-lg ring-1", c.direction === "inbound" ? "bg-chart-2/10 text-chart-2 ring-chart-2/20" : "bg-primary/10 text-primary ring-primary/20")}>
                        {c.direction === "inbound" ? <PhoneIncoming className="size-4" /> : <PhoneOutgoing className="size-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{c.customerName || c.customerPhone || c.toNumber || c.fromNumber || t("dialer.recent.unknown")}</div>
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
