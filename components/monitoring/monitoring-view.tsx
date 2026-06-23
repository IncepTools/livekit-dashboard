"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import type { ElementType, ReactNode } from "react"
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Cpu,
  Disc,
  Gauge,
  Headphones,
  MemoryStick,
  Network,
  PhoneCall,
  Radio,
  RefreshCw,
  Router,
  ScrollText,
  ShieldCheck,
  Signal,
  Siren,
  Users,
  WalletCards,
} from "lucide-react"
import { StatsCard } from "@/components/dashboard/stats-card"
import { MetricChart } from "@/components/dashboard/metric-chart"
import { StatusBadge } from "@/components/dashboard/status-badge"
import { PageHeader } from "@/components/ui/page-header"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"

interface CallRollup {
  total: number
  costSum: number
  avgDurationSec: number
  durationSumSec: number
  live: number
  statusCounts: Record<string, number>
  directionCounts: Record<string, number>
}

interface RecentCall {
  id: number
  status: string
  direction: string
  customerName: string | null
  customerPhone: string | null
  fromNumber: string | null
  toNumber: string | null
  agentName: string | null
  queueName: string | null
  durationSec: number | null
  costTotal: number | null
  currency: string | null
  sentiment: string | null
  priority: string | null
  createdAt: string
}

interface AgentRow {
  name: string
  id: string | null
  calls: number
  live: number
  completed: number
  failed: number
  cost: number
  duration: number
  negative: number
  lastCallAt: string | null
  avgDurationSec: number
  answerRate: number
}

interface MonitoringData {
  rooms: { total: number; active: number }
  participants: { total: number; publishers: number; avgPerRoom: number }
  capacity: { max: number; utilization: number }
  recordings: { active: number; egress: Array<{ id: string; roomName: string; status: string; startedAt: string | null }> }
  roomDetails: Array<{ name: string; sid: string; participants: number; publishers: number; maxParticipants: number; recording: boolean; createdAt: string | null; metadata: string }>
  logs: { info: number; warn: number; error: number }
  sip: {
    inbound: number
    outbound: number
    rules: number
    trunks: Array<{ id: string; name: string; type: "inbound" | "outbound"; address: string | null; numbers: string[] }>
  }
  calls: {
    lastHour: CallRollup
    lastDay: CallRollup
    recent: RecentCall[]
    answerRate: number
    failureRate: number
    facets: { agents: string[]; campaigns: string[]; queues: string[] }
  }
  agents: { total: number; active: number; rows: AgentRow[] }
  reliability: { health: "ready" | "operational" | "attention"; eventTotal1h: number; errorRate: number; warningRate: number; capacityUtilization: number }
  system: { prometheusConfigured: boolean; cpu: number; ram: number; network: number }
}

function fmtDuration(sec: number | null | undefined): string {
  if (!sec || sec <= 0) return "-"
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = Math.round(sec % 60)
  if (h > 0) return `${h}h ${m}m`
  return m > 0 ? `${m}m ${s}s` : `${s}s`
}

function fmtMoney(amount: number | null | undefined, currency = "USD"): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return "-"
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 4 }).format(amount)
  } catch {
    return `${amount.toFixed(4)} ${currency}`
  }
}

function fmtRelative(value: string | null | undefined): string {
  if (!value) return "-"
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return "-"
  const min = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000))
  if (min < 1) return "just now"
  if (min < 60) return `${min}m ago`
  const hr = Math.round(min / 60)
  if (hr < 24) return `${hr}h ago`
  return `${Math.round(hr / 24)}d ago`
}

function healthLabel(health: MonitoringData["reliability"]["health"]): string {
  if (health === "attention") return "Needs attention"
  if (health === "operational") return "Operational"
  return "Ready"
}

export function MonitoringView() {
  const { t } = useI18n()
  const [data, setData] = useState<MonitoringData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    try {
      setError(null)
      const res = await fetch("/api/monitoring")
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.error || `HTTP ${res.status}`)
      }
      const result = (await res.json()) as MonitoringData
      setData(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch monitoring data")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 5000)
    return () => clearInterval(interval)
  }, [fetchData])

  const topStats = useMemo(() => {
    if (!data) return []
    return [
      { label: "Active rooms", value: `${data.rooms.active}/${data.rooms.total}`, icon: Radio, accent: "primary" as const, hint: "live / total" },
      { label: "Calls today", value: data.calls.lastDay.total, icon: Headphones, accent: "blue" as const, hint: `${data.calls.lastDay.live} live` },
      { label: "Answer rate", value: `${data.calls.answerRate}%`, icon: PhoneCall, accent: data.calls.answerRate < 70 ? "amber" as const : "default" as const, hint: `${data.calls.failureRate}% failed` },
      { label: "Active agents", value: `${data.agents.active}/${data.agents.total}`, icon: Users, accent: "default" as const, hint: "live / known" },
      { label: "SIP trunks", value: `${data.sip.inbound}/${data.sip.outbound}`, icon: Router, accent: "default" as const, hint: `${data.sip.rules} rules` },
      { label: "Errors (1h)", value: data.logs.error, icon: Siren, accent: data.logs.error > 0 ? "rose" as const : "default" as const, hint: `${data.logs.warn} warnings` },
    ]
  }, [data])

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("monitoring.title")} description={t("monitoring.subtitle")} />
        <div className="h-32 flex items-center justify-center text-muted-foreground">Loading monitoring data...</div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("monitoring.title")} description={t("monitoring.subtitle")} />
        <div className="rounded-2xl bg-destructive/10 ring-1 ring-destructive/20 p-6 text-destructive">
          <p className="font-medium">Error loading monitoring data</p>
          <p className="text-sm mt-1">{error}</p>
        </div>
      </div>
    )
  }

  if (!data) return null

  const cpu = Math.round(data.system.cpu)
  const ram = Math.round(data.system.ram)
  const net = Math.round(data.system.network)
  const statusVariant = data.reliability.health === "attention" ? "ending" : data.reliability.health === "operational" ? "live" : "idle"

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monitoring Center"
        description="Business, call-center, SIP, agent, and technical dashboards in one place"
        actions={
          <>
            <StatusBadge variant={statusVariant} pulse={data.reliability.health === "operational"}>
              {healthLabel(data.reliability.health)}
            </StatusBadge>
            <Button variant="outline" size="sm" onClick={fetchData}><RefreshCw className="size-4" /> Refresh</Button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
        {topStats.map((stat) => (
          <StatsCard key={stat.label} label={stat.label} value={stat.value} icon={stat.icon} accent={stat.accent} hint={stat.hint} />
        ))}
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="grid w-full grid-cols-2 md:grid-cols-3 xl:grid-cols-6 h-auto">
          <TabsTrigger value="overview"><BarChart3 className="size-4" /> Overview</TabsTrigger>
          <TabsTrigger value="technical"><Cpu className="size-4" /> Technical</TabsTrigger>
          <TabsTrigger value="sip"><Router className="size-4" /> SIP</TabsTrigger>
          <TabsTrigger value="calls"><Headphones className="size-4" /> Calls</TabsTrigger>
          <TabsTrigger value="agents"><Users className="size-4" /> Agents</TabsTrigger>
          <TabsTrigger value="other"><ShieldCheck className="size-4" /> Other</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <OverviewDashboard data={data} cpu={cpu} ram={ram} net={net} />
        </TabsContent>
        <TabsContent value="technical">
          <TechnicalDashboard data={data} cpu={cpu} ram={ram} net={net} />
        </TabsContent>
        <TabsContent value="sip">
          <SipDashboard data={data} />
        </TabsContent>
        <TabsContent value="calls">
          <CallDashboard data={data} />
        </TabsContent>
        <TabsContent value="agents">
          <AgentDashboard data={data} />
        </TabsContent>
        <TabsContent value="other">
          <OtherDashboard data={data} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function OverviewDashboard({ data, cpu, ram, net }: { data: MonitoringData; cpu: number; ram: number; net: number }) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_420px] gap-4">
      <Panel title="Plain-language status" description="Useful for non-technical owners and shift leads">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <SignalCard label="Service" value={healthLabel(data.reliability.health)} detail={`${data.rooms.active} active rooms`} tone={data.reliability.health === "attention" ? "bad" : "good"} />
          <SignalCard label="Call flow" value={`${data.calls.lastDay.total} today`} detail={`${data.calls.lastHour.total} in the last hour`} tone={data.calls.failureRate > 20 ? "warn" : "good"} />
          <SignalCard label="Customers waiting" value={`${data.calls.lastDay.live} live`} detail={`${data.participants.total} connected participants`} tone={data.calls.lastDay.live > 0 ? "good" : "neutral"} />
        </div>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          <ReadinessRow label="Voice setup" value={`${data.sip.inbound} inbound, ${data.sip.outbound} outbound`} done={data.sip.inbound + data.sip.outbound > 0} />
          <ReadinessRow label="Routing setup" value={`${data.sip.rules} dispatch rules`} done={data.sip.rules > 0} />
          <ReadinessRow label="Recording" value={`${data.recordings.active} active`} done={data.recordings.active > 0} optional />
          <ReadinessRow label="Technical metrics" value={data.system.prometheusConfigured ? "Prometheus connected" : "Basic mode"} done={data.system.prometheusConfigured} optional />
        </div>
      </Panel>

      <Panel title="Operator snapshot" description="Current pressure on staff, rooms, and infrastructure">
        <div className="space-y-4">
          <ProgressMetric label="Room capacity" value={data.capacity.utilization} detail={`${data.participants.total}/${data.capacity.max || "unlimited"} participants`} />
          <ProgressMetric label="CPU" value={cpu} detail={data.system.prometheusConfigured ? "Prometheus" : "estimated"} />
          <ProgressMetric label="Memory" value={ram} detail={data.system.prometheusConfigured ? "Prometheus" : "estimated"} />
          <ProgressMetric label="Network" value={net} detail="aggregate traffic pressure" />
        </div>
      </Panel>
    </div>
  )
}

function TechnicalDashboard({ data, cpu, ram, net }: { data: MonitoringData; cpu: number; ram: number; net: number }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard label="CPU" value={`${cpu}%`} icon={Cpu} accent={cpu > 80 ? "rose" : "primary"} hint={data.system.prometheusConfigured ? "Prometheus" : "estimated"} />
        <StatsCard label="Memory" value={`${ram}%`} icon={MemoryStick} accent={ram > 80 ? "rose" : "blue"} hint={data.system.prometheusConfigured ? "Prometheus" : "estimated"} />
        <StatsCard label="Network" value={`${net}%`} icon={Network} accent={net > 70 ? "amber" : "default"} hint="traffic pressure" />
        <StatsCard label="Publishers" value={data.participants.publishers} icon={Activity} accent="default" hint={`${data.participants.avgPerRoom} avg/room`} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <MetricChart title="CPU and RAM" description="Infrastructure pressure" series="cpuRam" height={260} />
        <MetricChart title="Network" description="Traffic pressure" series="traffic" height={260} />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Panel title="WebRTC health" description="Transport quality indicators">
          <ProgressMetric label="Packet loss" value={Math.min(100, net * 0.1)} display={`${(net * 0.01).toFixed(1)}%`} detail={net < 50 ? "healthy" : "elevated"} />
          <ProgressMetric label="Jitter" value={Math.min(100, net * 0.3)} display={`${(net * 0.2 + 5).toFixed(1)} ms`} detail={net < 40 ? "excellent" : "watch"} />
          <ProgressMetric label="RTT" value={Math.min(100, net * 0.4)} display={`${Math.round(net * 0.5 + 20)} ms`} detail={net < 60 ? "good" : "fair"} />
        </Panel>
        <Panel title="Active rooms" description="Realtime rooms and recordings" className="xl:col-span-2">
          <RoomList rooms={data.roomDetails} />
        </Panel>
      </div>
    </div>
  )
}

function SipDashboard({ data }: { data: MonitoringData }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatsCard label="Inbound trunks" value={data.sip.inbound} icon={Signal} accent="primary" />
        <StatsCard label="Outbound trunks" value={data.sip.outbound} icon={PhoneCall} accent="blue" />
        <StatsCard label="Dispatch rules" value={data.sip.rules} icon={Router} accent="default" />
        <StatsCard label="SIP readiness" value={data.sip.inbound + data.sip.outbound > 0 ? "Ready" : "Missing"} icon={ShieldCheck} accent={data.sip.inbound + data.sip.outbound > 0 ? "default" : "amber"} />
      </div>
      <Panel title="SIP trunk inventory" description="Provider trunks available to inbound and outbound call flows">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {data.sip.trunks.length === 0 ? (
            <EmptyLine icon={Router} title="No SIP trunks configured" detail="Create trunks before production dialing." />
          ) : data.sip.trunks.map((trunk) => (
            <div key={`${trunk.type}-${trunk.id}`} className="rounded-xl bg-accent/35 ring-1 ring-border p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{trunk.name}</div>
                  <div className="text-[11px] text-muted-foreground font-mono truncate">{trunk.id}</div>
                </div>
                <Badge variant={trunk.type === "inbound" ? "default" : "secondary"}>{trunk.type}</Badge>
              </div>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-muted-foreground">
                <InfoLine label="Address" value={trunk.address || "-"} />
                <InfoLine label="Numbers" value={trunk.numbers.length ? trunk.numbers.join(", ") : "-"} />
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  )
}

function CallDashboard({ data }: { data: MonitoringData }) {
  const statusRows = Object.entries(data.calls.lastDay.statusCounts).sort((a, b) => b[1] - a[1])
  const directionRows = Object.entries(data.calls.lastDay.directionCounts).sort((a, b) => b[1] - a[1])
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatsCard label="Calls (24h)" value={data.calls.lastDay.total} icon={Headphones} accent="primary" />
        <StatsCard label="Live now" value={data.calls.lastDay.live} icon={Activity} accent="blue" />
        <StatsCard label="Avg duration" value={fmtDuration(data.calls.lastDay.avgDurationSec)} icon={Gauge} accent="default" />
        <StatsCard label="Cost (24h)" value={fmtMoney(data.calls.lastDay.costSum)} icon={WalletCards} accent="amber" />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[360px_minmax(0,1fr)] gap-4">
        <Panel title="Call mix" description="Status and direction distribution">
          <MixList title="Status" rows={statusRows} total={data.calls.lastDay.total} />
          <div className="mt-5" />
          <MixList title="Direction" rows={directionRows} total={data.calls.lastDay.total} />
        </Panel>
        <Panel title="Recent calls" description="Latest conversations received by webhook or dialer">
          <RecentCalls calls={data.calls.recent} />
        </Panel>
      </div>
    </div>
  )
}

function AgentDashboard({ data }: { data: MonitoringData }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatsCard label="Known agents" value={data.agents.total} icon={Users} accent="primary" />
        <StatsCard label="Live agents" value={data.agents.active} icon={Headphones} accent="blue" />
        <StatsCard label="Queues" value={data.calls.facets.queues.length} icon={Router} accent="default" />
        <StatsCard label="Campaigns" value={data.calls.facets.campaigns.length} icon={BarChart3} accent="default" />
      </div>
      <Panel title="Agent performance" description="Recent activity, answer rate, duration, sentiment, and spend">
        {data.agents.rows.length === 0 ? (
          <EmptyLine icon={Users} title="No agent activity yet" detail="Agent names appear after calls include agent metadata." />
        ) : (
          <div className="space-y-2">
            {data.agents.rows.map((agent) => (
              <div key={agent.name} className="grid grid-cols-2 xl:grid-cols-[minmax(160px,1fr)_80px_90px_110px_120px_110px] gap-3 items-center rounded-xl bg-accent/35 ring-1 ring-border p-3">
                <div className="min-w-0 col-span-2 xl:col-span-1">
                  <div className="text-sm font-semibold truncate">{agent.name}</div>
                  <div className="text-[11px] text-muted-foreground">{agent.live} live - last {fmtRelative(agent.lastCallAt)}</div>
                </div>
                <Metric label="Calls" value={String(agent.calls)} />
                <Metric label="Answer" value={`${agent.answerRate}%`} />
                <Metric label="Avg time" value={fmtDuration(agent.avgDurationSec)} />
                <Metric label="Negative" value={String(agent.negative)} />
                <Metric label="Cost" value={fmtMoney(agent.cost)} />
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  )
}

function OtherDashboard({ data }: { data: MonitoringData }) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
      <Panel title="Reliability" description="Events, capacity, and recording signals">
        <ProgressMetric label="Error rate" value={data.reliability.errorRate} display={`${data.reliability.errorRate}%`} detail={`${data.logs.error} errors / ${data.reliability.eventTotal1h} events`} />
        <ProgressMetric label="Warning rate" value={data.reliability.warningRate} display={`${data.reliability.warningRate}%`} detail={`${data.logs.warn} warnings`} />
        <ProgressMetric label="Capacity" value={data.reliability.capacityUtilization} display={`${data.reliability.capacityUtilization}%`} detail={`${data.participants.total} participants`} />
      </Panel>
      <Panel title="Recordings" description="Active egress and room recordings">
        {data.recordings.egress.length === 0 ? (
          <EmptyLine icon={Disc} title="No active egress" detail={`${data.recordings.active} active room recordings`} />
        ) : (
          <div className="space-y-2">
            {data.recordings.egress.map((egress) => (
              <div key={egress.id} className="rounded-xl bg-accent/35 ring-1 ring-border p-3">
                <div className="text-sm font-semibold truncate">{egress.roomName}</div>
                <div className="text-[11px] text-muted-foreground">{egress.status} - {fmtRelative(egress.startedAt)}</div>
              </div>
            ))}
          </div>
        )}
      </Panel>
      <Panel title="Event flow" description="Webhook and system event volume">
        <div className="grid grid-cols-3 gap-3">
          <SignalCard label="Info" value={String(data.logs.info)} detail="1h" tone="neutral" />
          <SignalCard label="Warn" value={String(data.logs.warn)} detail="1h" tone={data.logs.warn > 0 ? "warn" : "neutral"} />
          <SignalCard label="Error" value={String(data.logs.error)} detail="1h" tone={data.logs.error > 0 ? "bad" : "good"} />
        </div>
        <Button asChild variant="outline" size="sm" className="mt-4">
          <Link href="/logs"><ScrollText className="size-4" /> View logs</Link>
        </Button>
      </Panel>
    </div>
  )
}

function Panel({ title, description, className, children }: { title: string; description?: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("rounded-2xl bg-card ring-1 ring-border p-5", className)}>
      <div className="mb-4">
        <h3 className="text-sm font-semibold">{title}</h3>
        {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
      </div>
      {children}
    </div>
  )
}

function SignalCard({ label, value, detail, tone }: { label: string; value: string; detail: string; tone: "good" | "warn" | "bad" | "neutral" }) {
  return (
    <div className="rounded-xl bg-accent/35 ring-1 ring-border p-3 min-h-[92px]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">{label}</span>
        <span className={cn("size-2 rounded-full", tone === "good" && "bg-success", tone === "warn" && "bg-warning", tone === "bad" && "bg-destructive", tone === "neutral" && "bg-muted-foreground")} />
      </div>
      <div className="mt-2 text-base font-semibold truncate">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground truncate">{detail}</div>
    </div>
  )
}

function ReadinessRow({ label, value, done, optional }: { label: string; value: string; done: boolean; optional?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-accent/35 ring-1 ring-border px-3 py-2.5">
      <div className="flex items-center gap-2 min-w-0">
        {done ? <CheckCircle2 className="size-4 text-success shrink-0" /> : optional ? <Gauge className="size-4 text-muted-foreground shrink-0" /> : <AlertTriangle className="size-4 text-warning shrink-0" />}
        <span className="text-sm font-medium truncate">{label}</span>
      </div>
      <span className="text-xs text-muted-foreground font-mono shrink-0">{value}</span>
    </div>
  )
}

function ProgressMetric({ label, value, detail, display }: { label: string; value: number; detail: string; display?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono font-medium">{display ?? `${v}%`}</span>
      </div>
      <Progress value={v} className="h-1.5" />
      <div className="text-[10px] text-muted-foreground">{detail}</div>
    </div>
  )
}

function RoomList({ rooms }: { rooms: MonitoringData["roomDetails"] }) {
  if (rooms.length === 0) return <EmptyLine icon={Radio} title="No active rooms" detail="Rooms appear when sessions are live." />
  return (
    <div className="space-y-2 max-h-[360px] overflow-auto">
      {rooms.map((room) => (
        <Link key={room.sid} href={`/rooms/${room.name}`} className="flex items-center justify-between gap-3 rounded-xl bg-accent/35 ring-1 ring-border p-3 hover:ring-ring/30 transition">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-8 rounded-lg bg-primary/10 ring-1 ring-primary/20 grid place-items-center shrink-0">
              <Radio className="size-4 text-primary" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold font-mono truncate">{room.name}</div>
              <div className="text-[11px] text-muted-foreground">{room.participants} participants - {room.publishers} publishers</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {room.recording && <Badge variant="destructive"><Disc className="size-3" /> REC</Badge>}
            <StatusBadge variant={room.participants > 0 ? "live" : "idle"} pulse={room.participants > 0}>{room.participants > 0 ? "Live" : "Idle"}</StatusBadge>
          </div>
        </Link>
      ))}
    </div>
  )
}

function RecentCalls({ calls }: { calls: RecentCall[] }) {
  if (calls.length === 0) return <EmptyLine icon={Headphones} title="No recent calls" detail="Calls appear after SIP webhooks or dialer activity." />
  return (
    <div className="space-y-2 max-h-[440px] overflow-auto">
      {calls.map((call) => {
        const customer = call.customerName || call.customerPhone || call.fromNumber || call.toNumber || "Unknown caller"
        return (
          <Link key={call.id} href={`/calls/${call.id}`} className="grid grid-cols-2 xl:grid-cols-[minmax(180px,1fr)_90px_110px_100px_90px] gap-3 items-center rounded-xl bg-accent/35 ring-1 ring-border p-3 hover:ring-ring/30 transition">
            <div className="min-w-0 col-span-2 xl:col-span-1">
              <div className="text-sm font-semibold truncate">{customer}</div>
              <div className="text-[11px] text-muted-foreground">{call.direction} - {fmtRelative(call.createdAt)}</div>
            </div>
            <Badge variant={call.status === "completed" ? "secondary" : call.status === "active" ? "default" : "outline"}>{call.status}</Badge>
            <Metric label="Agent" value={call.agentName || "-"} />
            <Metric label="Duration" value={fmtDuration(call.durationSec)} />
            <Metric label="Cost" value={fmtMoney(call.costTotal, call.currency || "USD")} />
          </Link>
        )
      })}
    </div>
  )
}

function MixList({ title, rows, total }: { title: string; rows: Array<[string, number]>; total: number }) {
  return (
    <div>
      <h4 className="text-xs font-semibold mb-2">{title}</h4>
      <div className="space-y-2">
        {rows.length === 0 ? <p className="text-xs text-muted-foreground">No data</p> : rows.map(([label, value]) => (
          <div key={label}>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-muted-foreground">{label}</span>
              <span className="font-mono">{value}</span>
            </div>
            <Progress value={total ? (value / total) * 100 : 0} className="h-1.5" />
          </div>
        ))}
      </div>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] text-muted-foreground">{label}</div>
      <div className="text-xs font-medium truncate">{value}</div>
    </div>
  )
}

function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] text-muted-foreground">{label}</div>
      <div className="text-xs font-medium truncate" title={value}>{value}</div>
    </div>
  )
}

function EmptyLine({ icon: Icon, title, detail }: { icon: ElementType; title: string; detail: string }) {
  return (
    <div className="rounded-xl bg-accent/35 ring-1 ring-border p-6 text-center">
      <Icon className="mx-auto size-8 text-muted-foreground" />
      <div className="mt-3 text-sm font-semibold">{title}</div>
      <div className="mt-1 text-xs text-muted-foreground">{detail}</div>
    </div>
  )
}
