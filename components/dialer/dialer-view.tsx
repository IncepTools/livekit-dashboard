"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import Link from "next/link"
import {
  Room,
  RoomEvent,
  Track,
  type RemoteTrack,
  type RemoteTrackPublication,
  type RemoteParticipant,
} from "livekit-client"
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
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
} from "lucide-react"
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

interface Trunk { id: string; name: string; address: string; numbers: string[] }
interface ActiveCall {
  id: number
  room: string | null
  participantIdentity: string | null
  sipCallId: string | null
  toNumber: string | null
  customerName: string | null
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

const TERMINAL = ["completed", "failed", "no_answer", "busy", "canceled"]
const DISPOSITIONS = ["", "resolved", "follow_up", "callback", "no_answer", "not_interested", "sale", "voicemail"]

function wsUrl(url?: string | null) {
  return url ? url.replace(/^http/i, "ws") : ""
}
function clock(total: number) {
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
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
  const [audioState, setAudioState] = useState<"idle" | "connecting" | "connected" | "failed">("idle")
  const [muted, setMuted] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [disposition, setDisposition] = useState("")
  const [priority, setPriority] = useState("normal")
  const [notes, setNotes] = useState("")
  const [savingWrap, setSavingWrap] = useState(false)
  const [recent, setRecent] = useState<RecentCall[]>([])

  const roomRef = useRef<Room | null>(null)
  const audioRef = useRef<HTMLDivElement | null>(null)
  const pollRef = useRef<number | null>(null)
  const timerRef = useRef<number | null>(null)

  const selectedTrunk = trunks.find((t) => t.id === trunkId)
  const ended = TERMINAL.includes(status)
  const inProgress = Boolean(call) && !ended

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

  // Live timer once audio is connected.
  useEffect(() => {
    if (audioState === "connected" && !ended) {
      timerRef.current = window.setInterval(() => setSeconds((s) => s + 1), 1000)
      return () => { if (timerRef.current) window.clearInterval(timerRef.current) }
    }
    if (timerRef.current) { window.clearInterval(timerRef.current); timerRef.current = null }
  }, [audioState, ended])

  const stopPolling = useCallback(() => {
    if (pollRef.current) { window.clearInterval(pollRef.current); pollRef.current = null }
  }, [])

  const disconnectAudio = useCallback(async () => {
    try { await roomRef.current?.disconnect() } catch { /* ignore */ }
    roomRef.current = null
    if (audioRef.current) audioRef.current.innerHTML = ""
    setAudioState((s) => (s === "connected" || s === "connecting" ? "idle" : s))
  }, [])

  // Tear everything down on unmount.
  useEffect(() => () => { stopPolling(); roomRef.current?.disconnect().catch(() => {}) }, [stopPolling])

  const connectAudio = useCallback(async (roomName: string) => {
    setAudioState("connecting")
    try {
      const identity = `agent-${Date.now()}`
      const res = await fetch("/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identity, room: roomName, name: "Agent", canPublish: true, canSubscribe: true, canPublishData: true, ttlSeconds: 3600 }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Token failed")
      const ws = wsUrl(data.url)
      if (!ws) throw new Error("LIVEKIT_URL not set on server")

      const room = new Room({ adaptiveStream: true })
      room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, _pub: RemoteTrackPublication, _p: RemoteParticipant) => {
        if (track.kind === Track.Kind.Audio && audioRef.current) {
          const el = track.attach() as HTMLAudioElement
          el.autoplay = true
          audioRef.current.appendChild(el)
        }
      })
      room.on(RoomEvent.Disconnected, () => setAudioState("idle"))
      await room.connect(ws, data.token, { maxRetries: 3 })
      await room.localParticipant.setMicrophoneEnabled(true)
      roomRef.current = room
      setMuted(false)
      setAudioState("connected")
    } catch (err) {
      setAudioState("failed")
      toast.error(err instanceof Error ? err.message : "Audio connection failed")
    }
  }, [])

  const pollStatus = useCallback((id: number) => {
    stopPolling()
    pollRef.current = window.setInterval(async () => {
      try {
        const d = await fetch(`/api/calls/${id}`).then((r) => r.json())
        const s = d.call?.status as string | undefined
        if (s) {
          setStatus(s)
          if (TERMINAL.includes(s)) { stopPolling(); disconnectAudio() }
        }
      } catch { /* ignore */ }
    }, 3000)
  }, [stopPolling, disconnectAudio])

  async function placeCall() {
    if (!trunkId) return toast.error("Select an outbound trunk")
    if (!toNumber.trim()) return toast.error("Enter a number to dial")
    setPlacing(true)
    setSeconds(0)
    setStatus("created")
    setDisposition(""); setPriority("normal"); setNotes("")
    try {
      const res = await fetch("/api/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          trunkId,
          toNumber: toNumber.trim(),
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
        toNumber: data.call.toNumber ?? toNumber.trim(),
        customerName: customerName.trim() || null,
      }
      setCall(placed)
      setStatus(data.call.status || "ringing")
      toast.success(`Dialing ${placed.toNumber}`)
      pollStatus(placed.id)
      if (placed.room) connectAudio(placed.room)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to place call")
    } finally {
      setPlacing(false)
    }
  }

  async function toggleMute() {
    const room = roomRef.current
    if (!room) return
    const next = !muted
    try {
      await room.localParticipant.setMicrophoneEnabled(!next)
      setMuted(next)
    } catch {
      toast.error("Could not toggle mic")
    }
  }

  async function hangup() {
    if (!call) return
    try {
      await fetch(`/api/calls/${call.id}/hangup`, { method: "POST" })
    } catch { /* ignore */ }
    stopPolling()
    await disconnectAudio()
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
    disconnectAudio()
    setCall(null)
    setStatus("created")
    setSeconds(0)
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
      <div ref={audioRef} className="hidden" aria-hidden />
      <PageHeader title="Dialer" description="Place and handle calls right in the browser — a full softphone for your agents" />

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
              canCall={Boolean(trunkId && toNumber.trim())}
            />
          ) : (
            <CallConsole
              call={call}
              status={status}
              seconds={seconds}
              audioState={audioState}
              muted={muted}
              ended={ended}
              inProgress={inProgress}
              onMute={toggleMute}
              onHangup={hangup}
              onRetryAudio={() => call.room && connectAudio(call.room)}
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
          <div className="rounded-xl bg-card ring-1 ring-border p-4 space-y-3">
            <div className="text-sm font-semibold">Line settings</div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Outbound trunk</Label>
              {trunks.length === 0 ? (
                <p className="text-xs text-muted-foreground">No outbound trunks. <Link href="/trunks" className="text-primary hover:underline">Create one →</Link></p>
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
          </div>

          <div className="rounded-xl bg-card ring-1 ring-border overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <span className="text-sm font-semibold">Recent calls</span>
              <Link href="/calls" className="text-xs text-primary hover:underline">All</Link>
            </div>
            {recent.length === 0 ? (
              <div className="p-4"><EmptyState icon={Phone} title="No calls yet" description="Calls you place will show here." /></div>
            ) : (
              <ul className="divide-y divide-border">
                {recent.map((c) => (
                  <li key={c.id}>
                    <Link href={`/calls/${c.id}`} className="flex items-center gap-2 px-4 py-2.5 hover:bg-accent/40 transition">
                      {c.direction === "inbound" ? <PhoneIncoming className="size-3.5 text-chart-2 shrink-0" /> : <PhoneOutgoing className="size-3.5 text-primary shrink-0" />}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate">{c.customerName || c.customerPhone || c.toNumber || c.fromNumber || "Unknown"}</div>
                        <div className="text-[10px] text-muted-foreground font-mono truncate">{c.customerPhone || c.toNumber || c.fromNumber || "-"}</div>
                      </div>
                      <span className={cn("text-[10px] font-semibold px-1.5 py-0.5 rounded ring-1", statusStyles[c.status] || statusStyles.created)}>{c.status}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function Dialpad({
  toNumber, setToNumber, customerName, setCustomerName, onPress, onCall, placing, canCall,
}: {
  toNumber: string; setToNumber: (v: string) => void; customerName: string; setCustomerName: (v: string) => void
  onPress: (k: string) => void; onCall: () => void; placing: boolean; canCall: boolean
}) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"]
  return (
    <div className="rounded-xl bg-card ring-1 ring-border p-6 space-y-5 max-w-md mx-auto">
      <div className="space-y-2">
        <div className="relative">
          <Input
            value={toNumber}
            onChange={(e) => setToNumber(e.target.value)}
            placeholder="+14155550123"
            className="font-mono text-2xl h-14 text-center pe-10 tracking-wide"
            onKeyDown={(e) => { if (e.key === "Enter" && canCall) onCall() }}
          />
          {toNumber && (
            <button type="button" onClick={() => setToNumber(toNumber.slice(0, -1))} className="absolute end-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="backspace">
              <Delete className="size-5" />
            </button>
          )}
        </div>
        <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Customer name (optional)" />
      </div>

      <div className="grid grid-cols-3 gap-3">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => onPress(k)}
            className="h-16 rounded-xl bg-accent/40 ring-1 ring-border text-2xl font-semibold hover:bg-accent active:scale-95 transition grid place-items-center"
          >
            {k}
          </button>
        ))}
      </div>

      <Button onClick={onCall} disabled={!canCall || placing} size="lg" className="w-full h-14 text-base bg-success hover:bg-success/90 text-white">
        {placing ? <Loader2 className="size-5 animate-spin" /> : <Phone className="size-5" />}
        {placing ? "Calling..." : "Call"}
      </Button>
    </div>
  )
}

function CallConsole({
  call, status, seconds, audioState, muted, ended, inProgress,
  onMute, onHangup, onRetryAudio, disposition, setDisposition, priority, setPriority,
  notes, setNotes, onSave, onReset, saving, customerName, setCustomerName,
}: {
  call: ActiveCall; status: string; seconds: number; audioState: "idle" | "connecting" | "connected" | "failed"
  muted: boolean; ended: boolean; inProgress: boolean
  onMute: () => void; onHangup: () => void; onRetryAudio: () => void
  disposition: string; setDisposition: (v: string) => void; priority: string; setPriority: (v: string) => void
  notes: string; setNotes: (v: string) => void; onSave: () => void; onReset: () => void; saving: boolean
  customerName: string; setCustomerName: (v: string) => void
}) {
  const audioLabel = audioState === "connected" ? "Audio live" : audioState === "connecting" ? "Connecting audio…" : audioState === "failed" ? "Audio failed" : "Audio idle"
  return (
    <div className="rounded-xl bg-card ring-1 ring-border overflow-hidden">
      {/* Live banner */}
      <div className={cn("p-6 text-center", ended ? "bg-muted/40" : "bg-gradient-to-b from-primary/10 to-transparent")}>
        <div className="size-16 rounded-xl bg-primary/10 ring-1 ring-primary/20 grid place-items-center mx-auto">
          <UserRound className="size-8 text-primary" />
        </div>
        <h2 className="mt-3 text-xl font-semibold">{call.customerName || call.toNumber || "Outbound call"}</h2>
        <p className="text-sm text-muted-foreground font-mono">{call.toNumber}</p>
        <div className="mt-3 flex items-center justify-center gap-2">
          <span className={cn("text-[11px] font-semibold px-2 py-0.5 rounded-md ring-1", statusStyles[status] || statusStyles.created)}>{status}</span>
          <span className="text-sm tabular-nums text-muted-foreground">{clock(seconds)}</span>
          <span className={cn("inline-flex items-center gap-1 text-[11px]", audioState === "connected" ? "text-success" : audioState === "failed" ? "text-destructive" : "text-muted-foreground")}>
            {audioState === "connected" ? <Wifi className="size-3" /> : <WifiOff className="size-3" />} {audioLabel}
          </span>
        </div>
      </div>

      {/* Controls */}
      <div className="px-6 pb-2 flex items-center justify-center gap-3">
        <Button variant="outline" size="lg" className="rounded-full size-14 p-0" onClick={onMute} disabled={audioState !== "connected"} title={muted ? "Unmute" : "Mute"}>
          {muted ? <MicOff className="size-5 text-destructive" /> : <Mic className="size-5" />}
        </Button>
        {!ended ? (
          <Button size="lg" className="rounded-full size-16 p-0 bg-destructive hover:bg-destructive/90 text-white" onClick={onHangup} title="Hang up">
            <PhoneOff className="size-6" />
          </Button>
        ) : (
          <Button size="lg" variant="outline" className="rounded-full size-16 p-0" onClick={onReset} title="New call">
            <RotateCcw className="size-6" />
          </Button>
        )}
        {audioState === "failed" && !ended && (
          <Button variant="outline" size="lg" className="rounded-full size-14 p-0" onClick={onRetryAudio} title="Retry audio">
            <Wifi className="size-5" />
          </Button>
        )}
      </div>

      {/* Wrap-up */}
      <div className="p-6 space-y-3 border-t border-border mt-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">{ended ? "Wrap-up" : "Live notes"}</span>
          <Link href={`/calls/${call.id}`} className="text-xs text-primary hover:underline inline-flex items-center gap-1">Open full CRM <ExternalLink className="size-3" /></Link>
        </div>
        <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Customer name" />
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Disposition</Label>
            <Select value={disposition || "none"} onValueChange={(v) => setDisposition(v === "none" ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent>
                {DISPOSITIONS.map((d) => <SelectItem key={d || "none"} value={d || "none"}>{d ? d.replace(/_/g, " ") : "—"}</SelectItem>)}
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
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes captured during the call…" className="min-h-24" />
        <div className="flex justify-end gap-2">
          {ended && <Button variant="ghost" onClick={onReset}>Discard</Button>}
          <Button onClick={onSave} disabled={saving}><Save className="size-4" /> {saving ? "Saving…" : ended ? "Save & close" : "Save notes"}</Button>
        </div>
        {inProgress && <p className="text-[11px] text-muted-foreground text-center">Saving keeps the call live — hang up to finish.</p>}
      </div>
    </div>
  )
}
