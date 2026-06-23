"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BadgeDollarSign,
  Bot,
  Brain,
  Clock,
  FileText,
  Flag,
  Headphones,
  Link2,
  ListTree,
  MessageSquareText,
  Mic,
  Phone,
  PhoneIncoming,
  PhoneOff,
  PhoneOutgoing,
  Save,
  Tags,
  UserRound,
  Volume2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { EmptyState } from "@/components/ui/empty-state"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import {
  type CallRow,
  type JsonRecord,
  type Channel,
  PRIORITY_OPTIONS,
  SENTIMENT_OPTIONS,
  STATUS_OPTIONS,
  statusStyles,
  priorityStyles,
  sentimentStyles,
  asRecord,
  recordArray,
  firstString,
  firstNumber,
  fmtDuration,
  fmtMs,
  fmtDate,
  fmtMoney,
  currencyFor,
  channelAmount,
  channelTime,
  channelVendor,
  transcriptRows,
  aggregateChannel,
  totalCost,
  labelsFrom,
  vendorFor,
  qualityScore,
  customerLabel,
  customerPhone,
  splitList,
} from "@/lib/call-format"

interface CallEvent {
  id: string
  ts: number
  source: string
  level: string
  event: string
  message: string | null
  room: string | null
  participant: string | null
}

export function CallDetailView({ callId }: { callId: number }) {
  const router = useRouter()
  const [call, setCall] = useState<CallRow | null>(null)
  const [events, setEvents] = useState<CallEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchCall = useCallback(async (spinner = false) => {
    if (spinner) setLoading(true)
    try {
      const [callRes, evRes] = await Promise.all([
        fetch(`/api/calls/${callId}`),
        fetch(`/api/calls/${callId}/events`),
      ])
      const callData = await callRes.json().catch(() => ({}))
      if (!callRes.ok) throw new Error(callData.error || `HTTP ${callRes.status}`)
      setCall(callData.call as CallRow)
      setError(null)
      if (evRes.ok) {
        const evData = await evRes.json().catch(() => ({}))
        setEvents((evData.events || []) as CallEvent[])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load call")
    } finally {
      setLoading(false)
    }
  }, [callId])

  useEffect(() => { fetchCall(true) }, [fetchCall])
  useEffect(() => {
    if (!call || !["created", "ringing", "active"].includes(call.status)) return
    const id = setInterval(() => fetchCall(false), 5000)
    return () => clearInterval(id)
  }, [call, fetchCall])

  function pickup() {
    if (!call?.room) return
    window.open(`/join?room=${encodeURIComponent(call.room)}&mic=1&video=0`, "_blank", "noopener,noreferrer")
  }

  async function hangup() {
    if (!call || !confirm("Hang up this call?")) return
    try {
      const res = await fetch(`/api/calls/${call.id}/hangup`, { method: "POST" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      toast.success("Call hung up")
      await fetchCall(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to hang up")
    }
  }

  if (loading) {
    return <div className="grid place-items-center min-h-[60vh]"><Spinner className="size-6 text-muted-foreground" /></div>
  }
  if (error || !call) {
    return (
      <div className="space-y-4">
        <BackLink />
        <EmptyState icon={AlertTriangle} title="Call unavailable" description={error || "This call could not be found."} />
      </div>
    )
  }

  const phone = customerPhone(call)
  const flags = labelsFrom(call.flags)
  const tags = labelsFrom(call.tags)
  const canHangup = Boolean(call.room && call.participantIdentity && ["ringing", "active"].includes(call.status))
  const canJoin = Boolean(call.room) && ["ringing", "active"].includes(call.status)

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <BackLink />
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={!canJoin} onClick={pickup} title={canJoin ? "Join the live room" : "Call is not live — nothing to join"}><Link2 className="size-4" /> Join room</Button>
          <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" disabled={!canHangup} onClick={hangup}><PhoneOff className="size-4" /> Hang up</Button>
        </div>
      </div>

      {/* Header card */}
      <div className="rounded-xl bg-card ring-1 ring-border p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="size-12 rounded-xl bg-primary/10 ring-1 ring-primary/20 grid place-items-center shrink-0">
              {call.direction === "inbound" ? <PhoneIncoming className="size-5 text-chart-2" /> : <PhoneOutgoing className="size-5 text-primary" />}
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-semibold truncate">{customerLabel(call)}</h1>
              <p className="text-sm text-muted-foreground font-mono truncate">{phone || call.sipCallId || `Call #${call.id}`}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Pill value={call.status} styles={statusStyles} title={call.error || call.disconnectReason || ""} />
                <Pill value={call.priority || "normal"} styles={priorityStyles} />
                <Pill value={call.sentiment || "neutral"} styles={sentimentStyles} />
                <Badge variant="outline" className="capitalize">{call.direction}</Badge>
                {call.disposition && <Badge variant="secondary">{call.disposition}</Badge>}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 text-end">
            <HeaderStat label="Duration" value={fmtDuration(call.durationSec)} />
            <HeaderStat label="Cost" value={fmtMoney(totalCost(call), currencyFor(call.costs) || call.currency || "USD")} />
            <HeaderStat label="Messages" value={String(transcriptRows(call).length)} />
          </div>
        </div>
        {(flags.length > 0 || tags.length > 0) && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {flags.map((flag) => <Badge key={`f-${flag}`} variant="outline" className="border-warning/40 text-warning"><Flag className="size-3" /> {flag}</Badge>)}
            {tags.map((tag) => <Badge key={`t-${tag}`} variant="secondary"><Tags className="size-3" /> {tag}</Badge>)}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[300px_minmax(0,1fr)] gap-5 items-start">
        <InfoSidebar call={call} />

        <div className="rounded-xl bg-card ring-1 ring-border overflow-hidden">
          <Tabs defaultValue="overview" className="p-4">
            <TabsList className="flex flex-wrap h-auto">
              <TabsTrigger value="overview"><Activity className="size-4" /> Overview</TabsTrigger>
              <TabsTrigger value="conversation"><MessageSquareText className="size-4" /> Conversation</TabsTrigger>
              <TabsTrigger value="costs"><BadgeDollarSign className="size-4" /> Costs &amp; Vendors</TabsTrigger>
              <TabsTrigger value="timeline"><ListTree className="size-4" /> Timeline</TabsTrigger>
              <TabsTrigger value="recordings"><Headphones className="size-4" /> Recordings</TabsTrigger>
              <TabsTrigger value="crm"><FileText className="size-4" /> CRM</TabsTrigger>
              <TabsTrigger value="raw"><AlertTriangle className="size-4" /> Raw</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="pt-4"><OverviewTab call={call} /></TabsContent>
            <TabsContent value="conversation" className="pt-4"><ConversationTab call={call} /></TabsContent>
            <TabsContent value="costs" className="pt-4"><CostsTab call={call} /></TabsContent>
            <TabsContent value="timeline" className="pt-4"><TimelineTab events={events} /></TabsContent>
            <TabsContent value="recordings" className="pt-4"><RecordingsTab call={call} /></TabsContent>
            <TabsContent value="crm" className="pt-4"><CrmEditor call={call} onUpdated={(c) => setCall(c)} /></TabsContent>
            <TabsContent value="raw" className="pt-4"><RawTab call={call} /></TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  )
}

function BackLink() {
  return (
    <Link href="/calls" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" /> Back to calls
    </Link>
  )
}

function HeaderStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="text-base font-semibold tabular-nums">{value}</div>
    </div>
  )
}

function Pill({ value, styles, title }: { value: string; styles: Record<string, string>; title?: string }) {
  return (
    <span className={cn("text-[11px] font-semibold px-2 py-0.5 rounded-md ring-1 whitespace-nowrap", styles[value] || styles.normal || styles.created)} title={title}>
      {value}
    </span>
  )
}

function InfoSidebar({ call }: { call: CallRow }) {
  const customer: Array<[string, string]> = [
    ["Name", call.customerName || "-"],
    ["Phone", call.customerPhone || customerPhone(call) || "-"],
    ["Email", call.customerEmail || "-"],
    ["Company", call.customerCompany || "-"],
    ["Customer ID", call.customerId || "-"],
  ]
  const routing: Array<[string, string]> = [
    ["Agent", call.agentName || call.participantIdentity || "-"],
    ["Queue", call.queueName || "-"],
    ["Campaign", call.campaignName || "-"],
    ["Language", call.language || "-"],
    ["Intent", call.intent || "-"],
  ]
  const telephony: Array<[string, string]> = [
    ["Telephony vendor", vendorFor(call, "telephony")],
    ["Room", call.room || "-"],
    ["SIP call id", call.sipCallId || "-"],
    ["Trunk", call.trunkId || "-"],
    ["Region", call.region || "-"],
  ]
  return (
    <div className="space-y-4">
      <InfoCard icon={UserRound} title="Customer" rows={customer} />
      <InfoCard icon={Headphones} title="Routing" rows={routing} />
      <InfoCard icon={Phone} title="Telephony" rows={telephony} mono />
    </div>
  )
}

function InfoCard({ icon: Icon, title, rows, mono }: { icon: React.ElementType; title: string; rows: Array<[string, string]>; mono?: boolean }) {
  return (
    <div className="rounded-xl bg-card ring-1 ring-border p-4">
      <div className="flex items-center gap-2 text-sm font-semibold mb-3"><Icon className="size-4 text-primary" /> {title}</div>
      <dl className="space-y-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-start justify-between gap-3">
            <dt className="text-[11px] text-muted-foreground shrink-0 pt-0.5">{label}</dt>
            <dd className={cn("text-xs font-medium text-end break-all", mono && "font-mono")} title={value}>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function OverviewTab({ call }: { call: CallRow }) {
  const quality = qualityScore(call)
  const lifecycle: Array<[string, string]> = [
    ["Created", fmtDate(call.createdAt)],
    ["Started", fmtDate(call.startedAt)],
    ["Answered", fmtDate(call.answeredAt)],
    ["Ended", fmtDate(call.endedAt)],
  ]
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Signal label="Quality" value={quality === null ? "-" : `${Math.round(quality)}%`} tone={quality !== null && quality < 70 ? "bad" : quality !== null ? "good" : "neutral"} />
        <Signal label="Sentiment" value={call.sentiment || "-"} tone={call.sentiment === "negative" ? "bad" : call.sentiment === "positive" ? "good" : "neutral"} />
        <Signal label="Intent" value={call.intent || "-"} tone="neutral" />
        <Signal label="Disposition" value={call.disposition || "-"} tone="neutral" />
      </div>

      <div className="border-t border-border pt-4 space-y-2">
        <SectionTitle icon={FileText} title="Summary" />
        <p className="text-sm leading-6 text-muted-foreground whitespace-pre-wrap">{call.summary || "No summary captured."}</p>
      </div>

      {call.notes && (
        <div className="border-t border-border pt-4 space-y-2">
          <SectionTitle icon={FileText} title="Notes" />
          <p className="text-sm leading-6 text-muted-foreground whitespace-pre-wrap">{call.notes}</p>
        </div>
      )}

      <div className="border-t border-border pt-4">
        <SectionTitle icon={Clock} title="Lifecycle" />
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {lifecycle.map(([label, value]) => (
            <div key={label} className="rounded-xl bg-accent/35 ring-1 ring-border p-3">
              <div className="text-[11px] text-muted-foreground">{label}</div>
              <div className="mt-1 text-xs font-medium">{value}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function ConversationTab({ call }: { call: CallRow }) {
  const messages = transcriptRows(call)
  if (!messages.length) {
    return <EmptyState icon={MessageSquareText} title="No conversation yet" description="Transcript messages sent by webhook appear here, each with its own STT / LLM / TTS cost." />
  }
  return (
    <ScrollArea className="h-[620px] pe-3">
      <div className="space-y-3">
        {messages.map((message, index) => <MessageBubble key={String(message.id ?? index)} message={message} />)}
      </div>
    </ScrollArea>
  )
}

function MessageBubble({ message }: { message: JsonRecord }) {
  const role = firstString(message, ["role", "speaker", "type"]) || "message"
  const isAgent = /agent|assistant|bot|system/i.test(role)
  const at = firstString(message, ["at", "time", "timestamp", "ts"])
  const costs = asRecord(message.costs)
  const latency = asRecord(message.latency)
  const vendor = asRecord(message.vendor)
  const text = firstString(message, ["text", "content", "message"]) || ""
  const sentiment = firstString(message, ["sentiment"])
  const tokens = firstNumber(message, ["tokens", "totalTokens", "llmTokens"])

  return (
    <div className={cn("rounded-xl ring-1 ring-border p-3", isAgent ? "bg-primary/5" : "bg-accent/35")}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className={cn("size-7 rounded-lg grid place-items-center ring-1", isAgent ? "bg-primary/10 ring-primary/20" : "bg-card ring-border")}>
            {isAgent ? <Bot className="size-3.5 text-primary" /> : <UserRound className="size-3.5 text-muted-foreground" />}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold capitalize">{role}</div>
            <div className="text-[11px] text-muted-foreground font-mono truncate">{at ? fmtDate(at) : "-"}</div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {tokens !== null && <Badge variant="outline" className="text-[10px]">{tokens} tok</Badge>}
          {sentiment && <Badge variant="outline">{sentiment}</Badge>}
        </div>
      </div>
      <p className="mt-3 text-sm leading-6 whitespace-pre-wrap">{text}</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <CostCell icon={Mic} label="STT" amount={channelAmount(costs, "stt")} time={channelTime(costs, "stt") ?? firstNumber(latency, ["sttMs"])} vendor={channelVendor(costs, "stt") || firstString(vendor, ["stt"])} currency={currencyFor(costs)} />
        <CostCell icon={Brain} label="LLM" amount={channelAmount(costs, "llm")} time={channelTime(costs, "llm") ?? firstNumber(latency, ["llmMs", "firstTokenMs"])} vendor={channelVendor(costs, "llm") || firstString(vendor, ["llm"])} currency={currencyFor(costs)} />
        <CostCell icon={Volume2} label="TTS" amount={channelAmount(costs, "tts")} time={channelTime(costs, "tts") ?? firstNumber(latency, ["ttsMs"])} vendor={channelVendor(costs, "tts") || firstString(vendor, ["tts"])} currency={currencyFor(costs)} />
      </div>
    </div>
  )
}

function CostCell({ icon: Icon, label, amount, time, vendor, currency }: { icon: React.ElementType; label: string; amount: number | null; time: number | null; vendor: string | null; currency: string }) {
  return (
    <div className="rounded-lg bg-background/50 ring-1 ring-border p-2 min-h-[78px]">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold"><Icon className="size-3.5 text-primary" /> {label}</div>
      <div className="mt-1 text-xs tabular-nums">{fmtMoney(amount, currency)}</div>
      <div className="text-[11px] text-muted-foreground tabular-nums">{fmtMs(time)}</div>
      <div className="text-[11px] text-muted-foreground truncate" title={vendor || undefined}>{vendor || "-"}</div>
    </div>
  )
}

function CostsTab({ call }: { call: CallRow }) {
  const currency = currencyFor(call.costs) || call.currency || "USD"
  const latency = asRecord(call.latency)
  const costs = asRecord(call.costs)
  const channelRow = (channel: Channel) => ({
    vendor: vendorFor(call, channel),
    amount: aggregateChannel(call, channel),
    time: channelTime(costs, channel) ?? firstNumber(latency, [`${channel}Ms`]),
    tokens: firstNumber(asRecord(costs[channel]), ["tokens"]),
    model: firstString(asRecord(costs[channel]), ["model"]),
  })
  const rows = [
    { channel: "Telephony", icon: Phone, ...{ vendor: vendorFor(call, "telephony"), amount: null as number | null, time: call.durationSec ? call.durationSec * 1000 : null, tokens: null as number | null, model: null as string | null } },
    { channel: "STT", icon: Mic, ...channelRow("stt") },
    { channel: "LLM", icon: Brain, ...channelRow("llm") },
    { channel: "TTS", icon: Volume2, ...channelRow("tts") },
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Signal label="Total cost" value={fmtMoney(totalCost(call), currency)} tone="neutral" />
        <Signal label="LLM" value={fmtMoney(aggregateChannel(call, "llm"), currency)} tone="neutral" />
        <Signal label="STT" value={fmtMoney(aggregateChannel(call, "stt"), currency)} tone="neutral" />
        <Signal label="TTS" value={fmtMoney(aggregateChannel(call, "tts"), currency)} tone="neutral" />
      </div>

      <div className="rounded-xl ring-1 ring-border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Layer</TableHead>
              <TableHead>Vendor / Model</TableHead>
              <TableHead className="text-end">Tokens</TableHead>
              <TableHead className="text-end">Cost</TableHead>
              <TableHead className="text-end">Time</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const Icon = row.icon
              return (
                <TableRow key={row.channel}>
                  <TableCell className="font-medium"><span className="inline-flex items-center gap-2"><Icon className="size-4 text-primary" /> {row.channel}</span></TableCell>
                  <TableCell className="text-sm">
                    {row.vendor}{row.model ? <span className="text-muted-foreground"> · {row.model}</span> : null}
                  </TableCell>
                  <TableCell className="text-end text-sm tabular-nums">{row.tokens ?? "-"}</TableCell>
                  <TableCell className="text-end text-sm tabular-nums">{row.amount === null ? "-" : fmtMoney(row.amount, currency)}</TableCell>
                  <TableCell className="text-end text-sm tabular-nums">{fmtMs(row.time)}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      <JsonBlock title="Cost & latency payload" value={{ vendor: call.vendor, costs: call.costs, latency: call.latency, quality: call.quality }} />
    </div>
  )
}

const EVENT_LABELS: Record<string, string> = {
  participant_joined: "Participant joined",
  participant_left: "Participant left",
  track_published: "Track published",
  track_unpublished: "Track unpublished",
  room_started: "Room started",
  room_finished: "Room finished",
  "call.outbound.created": "Outbound call created",
  "call.outbound.ringing": "Outbound call ringing",
  "call.outbound.failed": "Outbound call failed",
}

function humanizeEvent(event: string): string {
  if (EVENT_LABELS[event]) return EVENT_LABELS[event]
  return event
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function TimelineTab({ events }: { events: CallEvent[] }) {
  if (!events.length) {
    return <EmptyState icon={ListTree} title="No events yet" description="LiveKit and SIP webhook events for this call appear here in order." />
  }
  const dot: Record<string, string> = { error: "bg-destructive", warn: "bg-warning", info: "bg-primary" }
  return (
    <ScrollArea className="h-[560px] pe-3">
      <ol className="relative ms-2 border-s border-border">
        {events.map((ev) => (
          <li key={ev.id} className="ms-4 pb-5 last:pb-0">
            <span className={cn("absolute -start-1.5 mt-1.5 size-3 rounded-full ring-4 ring-card", dot[ev.level] || "bg-muted")} />
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium">{humanizeEvent(ev.event)}</span>
              <Badge variant="outline" className="text-[10px] uppercase">{ev.source}</Badge>
              {ev.level !== "info" && <Badge variant="outline" className={cn("text-[10px] uppercase", ev.level === "error" ? "border-destructive/40 text-destructive" : "border-warning/40 text-warning")}>{ev.level}</Badge>}
            </div>
            <div className="text-[11px] text-muted-foreground font-mono">{fmtDate(new Date(ev.ts * 1000).toISOString())}</div>
            {ev.message && <p className="mt-1 text-xs text-muted-foreground">{ev.message}</p>}
            <code className="mt-0.5 block text-[10px] text-muted-foreground/70 font-mono">{ev.event}</code>
          </li>
        ))}
      </ol>
    </ScrollArea>
  )
}

function RecordingsTab({ call }: { call: CallRow }) {
  const recordings = recordArray(call.recordings)
  if (!recordings.length) {
    return <EmptyState icon={Headphones} title="No recordings" description="Recording URLs delivered by webhook (recordings / egress) appear here with a player." />
  }
  return (
    <div className="space-y-3">
      {recordings.map((rec, index) => {
        const url = firstString(rec, ["url", "downloadUrl", "fileUrl", "location", "uri", "playbackUrl"])
        const kind = firstString(rec, ["kind", "type", "mediaType"]) || "audio"
        const duration = firstNumber(rec, ["durationSec", "duration", "durationSeconds"])
        return (
          <div key={url || index} className="rounded-xl ring-1 ring-border p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium"><Headphones className="size-4 text-primary" /> Recording {index + 1}</div>
              <div className="flex items-center gap-2">
                <Badge variant="outline">{kind}</Badge>
                {duration !== null && <span className="text-xs text-muted-foreground tabular-nums">{fmtDuration(duration)}</span>}
              </div>
            </div>
            {url ? (
              <>
                <audio controls preload="none" src={url} className="w-full" />
                <a href={url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline break-all">{url}</a>
              </>
            ) : (
              <pre className="text-[11px] text-muted-foreground overflow-auto">{JSON.stringify(rec, null, 2)}</pre>
            )}
          </div>
        )
      })}
    </div>
  )
}

function RawTab({ call }: { call: CallRow }) {
  const custom = asRecord(asRecord(call.crm).custom)
  return (
    <div className="space-y-3">
      {Object.keys(custom).length > 0 && <JsonBlock title="Custom fields" value={custom} />}
      <JsonBlock title="CRM" value={call.crm} />
      <JsonBlock title="Metadata" value={call.metadata} />
      <JsonBlock title="Transcript" value={call.transcript} />
    </div>
  )
}

function CrmEditor({ call, onUpdated }: { call: CallRow; onUpdated: (call: CallRow) => void }) {
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState(() => initForm(call))

  useEffect(() => { setForm(initForm(call)) }, [call])

  const set = (key: keyof ReturnType<typeof initForm>) => (value: string) => setForm((f) => ({ ...f, [key]: value }))

  async function save() {
    setBusy(true)
    try {
      const res = await fetch(`/api/calls/${call.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: form.status,
          customerName: form.customerName,
          customerEmail: form.customerEmail,
          customerCompany: form.customerCompany,
          customerPhone: form.customerPhone,
          agentName: form.agentName,
          queueName: form.queueName,
          campaignName: form.campaignName,
          disposition: form.disposition,
          priority: form.priority,
          sentiment: form.sentiment,
          intent: form.intent,
          language: form.language,
          summary: form.summary,
          notes: form.notes,
          flags: splitList(form.flags),
          tags: splitList(form.tags),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      onUpdated(data.call as CallRow)
      toast.success("Call updated")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save call")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <SectionTitle icon={UserRound} title="Customer & routing" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FieldInput label="Customer name" value={form.customerName} onChange={set("customerName")} />
        <FieldInput label="Phone" value={form.customerPhone} onChange={set("customerPhone")} />
        <FieldInput label="Email" value={form.customerEmail} onChange={set("customerEmail")} />
        <FieldInput label="Company" value={form.customerCompany} onChange={set("customerCompany")} />
        <FieldInput label="Agent" value={form.agentName} onChange={set("agentName")} />
        <FieldInput label="Queue" value={form.queueName} onChange={set("queueName")} />
        <FieldInput label="Campaign" value={form.campaignName} onChange={set("campaignName")} />
        <FieldInput label="Language" value={form.language} onChange={set("language")} />
      </div>

      <SectionTitle icon={Activity} title="Classification" />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <FieldSelect label="Status" value={form.status} onChange={set("status")} options={[...STATUS_OPTIONS]} />
        <FieldSelect label="Priority" value={form.priority} onChange={set("priority")} options={[...PRIORITY_OPTIONS]} />
        <FieldSelect label="Sentiment" value={form.sentiment} onChange={set("sentiment")} options={[...SENTIMENT_OPTIONS]} />
        <FieldInput label="Disposition" value={form.disposition} onChange={set("disposition")} placeholder="resolved" />
      </div>
      <FieldInput label="Intent" value={form.intent} onChange={set("intent")} placeholder="billing_dispute" />

      <SectionTitle icon={FileText} title="Notes" />
      <FieldArea label="Summary" value={form.summary} onChange={set("summary")} className="min-h-24" />
      <FieldArea label="Notes" value={form.notes} onChange={set("notes")} className="min-h-28" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FieldInput label="Flags (comma-separated)" value={form.flags} onChange={set("flags")} placeholder="escalation-risk, callback" />
        <FieldInput label="Tags (comma-separated)" value={form.tags} onChange={set("tags")} placeholder="vip, renewal" />
      </div>

      <div className="flex justify-end">
        <Button onClick={save} disabled={busy}><Save className="size-4" /> {busy ? "Saving..." : "Save changes"}</Button>
      </div>
    </div>
  )
}

function initForm(call: CallRow) {
  return {
    status: call.status || "active",
    customerName: call.customerName || "",
    customerPhone: call.customerPhone || "",
    customerEmail: call.customerEmail || "",
    customerCompany: call.customerCompany || "",
    agentName: call.agentName || "",
    queueName: call.queueName || "",
    campaignName: call.campaignName || "",
    language: call.language || "",
    intent: call.intent || "",
    disposition: call.disposition || "",
    priority: call.priority || "normal",
    sentiment: call.sentiment || "neutral",
    summary: call.summary || "",
    notes: call.notes || "",
    flags: labelsFrom(call.flags).join(", "),
    tags: labelsFrom(call.tags).join(", "),
  }
}

function FieldInput({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  )
}

function FieldArea({ label, value, onChange, className }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">{label}</Label>
      <Textarea className={className} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

function FieldSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>{options.map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  )
}

function SectionTitle({ icon: Icon, title }: { icon: React.ElementType; title: string }) {
  return <div className="flex items-center gap-2 text-sm font-semibold"><Icon className="size-4 text-primary" /> {title}</div>
}

function Signal({ label, value, tone }: { label: string; value: string; tone: "good" | "bad" | "neutral" }) {
  return (
    <div className={cn(
      "rounded-xl ring-1 p-3 min-h-[72px]",
      tone === "good" && "bg-success/5 ring-success/20",
      tone === "bad" && "bg-destructive/5 ring-destructive/20",
      tone === "neutral" && "bg-accent/35 ring-border",
    )}>
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="mt-1 text-base font-semibold truncate capitalize">{value}</div>
    </div>
  )
}

function JsonBlock({ title, value }: { title: string; value: unknown }) {
  return (
    <div className="space-y-2">
      <SectionTitle icon={AlertTriangle} title={title} />
      <pre className="max-h-72 overflow-auto rounded-xl bg-muted/40 ring-1 ring-border p-3 text-[11px] leading-5 text-muted-foreground">
        {JSON.stringify(value ?? null, null, 2)}
      </pre>
    </div>
  )
}
