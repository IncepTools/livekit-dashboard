"use client"

import Link from "next/link"
import type { ElementType, ReactNode } from "react"
import { AlertTriangle, CheckCircle2, Disc, Gauge, Headphones, Radio } from "lucide-react"
import { StatusBadge } from "@/components/shared/status-badge"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { MonitoringData, RecentCall, SignalTone } from "../monitoring.types"
import { fmtDuration, fmtMoney, fmtRelative } from "../monitoring.utils"

export function Panel({ title, description, className, children }: { title: string; description?: string; className?: string; children: ReactNode }) {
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

export function SignalCard({ label, value, detail, tone }: { label: string; value: string; detail: string; tone: SignalTone }) {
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

export function ReadinessRow({ label, value, done, optional }: { label: string; value: string; done: boolean; optional?: boolean }) {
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

export function ProgressMetric({ label, value, detail, display }: { label: string; value: number; detail: string; display?: string }) {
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

export function RoomList({ rooms }: { rooms: MonitoringData["roomDetails"] }) {
  const { t } = useI18n()
  if (rooms.length === 0) return <EmptyLine icon={Radio} title={t("monitoring.rooms.noActiveTitle")} detail={t("monitoring.rooms.noActiveDetail")} />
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
              <div className="text-[11px] text-muted-foreground">{room.participants} {t("monitoring.rooms.participants")} - {room.publishers} {t("monitoring.rooms.publishers")}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {room.recording && <Badge variant="destructive"><Disc className="size-3" /> {t("monitoring.rooms.rec")}</Badge>}
            <StatusBadge variant={room.participants > 0 ? "live" : "idle"} pulse={room.participants > 0}>{room.participants > 0 ? t("monitoring.rooms.live") : t("monitoring.rooms.idle")}</StatusBadge>
          </div>
        </Link>
      ))}
    </div>
  )
}

export function RecentCalls({ calls }: { calls: RecentCall[] }) {
  const { t } = useI18n()
  if (calls.length === 0) return <EmptyLine icon={Headphones} title={t("monitoring.calls.noRecentTitle")} detail={t("monitoring.calls.noRecentDetail")} />
  return (
    <div className="space-y-2 max-h-[440px] overflow-auto">
      {calls.map((call) => {
        const customer = call.customerName || call.customerPhone || call.fromNumber || call.toNumber || t("monitoring.calls.unknownCaller")
        return (
          <Link key={call.id} href={`/calls/${call.id}`} className="grid grid-cols-2 xl:grid-cols-[minmax(180px,1fr)_90px_110px_100px_90px] gap-3 items-center rounded-xl bg-accent/35 ring-1 ring-border p-3 hover:ring-ring/30 transition">
            <div className="min-w-0 col-span-2 xl:col-span-1">
              <div className="text-sm font-semibold truncate">{customer}</div>
              <div className="text-[11px] text-muted-foreground">{call.direction} - {fmtRelative(call.createdAt)}</div>
            </div>
            <Badge variant={call.status === "completed" ? "secondary" : call.status === "active" ? "default" : "outline"}>{call.status}</Badge>
            <Metric label={t("monitoring.calls.agent")} value={call.agentName || "-"} />
            <Metric label={t("monitoring.calls.duration")} value={fmtDuration(call.durationSec)} />
            <Metric label={t("monitoring.calls.cost")} value={fmtMoney(call.costTotal, call.currency || "USD")} />
          </Link>
        )
      })}
    </div>
  )
}

export function MixList({ title, rows, total }: { title: string; rows: Array<[string, number]>; total: number }) {
  const { t } = useI18n()
  return (
    <div>
      <h4 className="text-xs font-semibold mb-2">{title}</h4>
      <div className="space-y-2">
        {rows.length === 0 ? <p className="text-xs text-muted-foreground">{t("monitoring.calls.noData")}</p> : rows.map(([label, value]) => (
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

export function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] text-muted-foreground">{label}</div>
      <div className="text-xs font-medium truncate">{value}</div>
    </div>
  )
}

export function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] text-muted-foreground">{label}</div>
      <div className="text-xs font-medium truncate" title={value}>{value}</div>
    </div>
  )
}

export function EmptyLine({ icon: Icon, title, detail }: { icon: ElementType; title: string; detail: string }) {
  return (
    <div className="rounded-xl bg-accent/35 ring-1 ring-border p-6 text-center">
      <Icon className="mx-auto size-8 text-muted-foreground" />
      <div className="mt-3 text-sm font-semibold">{title}</div>
      <div className="mt-1 text-xs text-muted-foreground">{detail}</div>
    </div>
  )
}
