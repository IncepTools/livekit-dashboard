"use client"

import Link from "next/link"
import {
  ArrowRight,
  Clock4,
  Gauge,
  Globe2,
  Headphones,
  PhoneCall,
  Users,
  WalletCards,
} from "lucide-react"
import { StatusBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/lib/i18n"
import { useRooms } from "@/hooks/useRooms"
import { useMetrics } from "@/hooks/useMetrics"
import { formatDuration } from "@/lib/utils"
import { formatPct, LIVE_THRESHOLD_MS } from "@/lib/metrics"
import { CompactStat } from "./compact-stat"
import { SignalTile } from "./signal-tile"

// Business landing: the day-to-day operations summary for agents and managers.
// All LiveKit infra/management telemetry lives on /monitoring.
export function DashboardView() {
  const { t } = useI18n()
  const { rooms } = useRooms()
  const { metrics } = useMetrics()

  const live = metrics?.live
  const region = metrics?.region ?? "auto"
  const nodes = metrics?.host?.nodes ?? null
  const nodeLabel = nodes ? `${nodes} node${nodes === 1 ? "" : "s"} - ${region}` : region
  const isLive = Boolean(metrics?.updatedAt && Date.now() - metrics.updatedAt < LIVE_THRESHOLD_MS)
  const callHealth = (metrics?.logs.error1h ?? 0) > 0
    ? t("dashboard.ops.health.needsAttention")
    : isLive
      ? t("dashboard.ops.health.operational")
      : t("dashboard.ops.health.waiting")
  const answerFlow = metrics?.calls.leaves1h || metrics?.calls.joins1h
    ? formatPct(((metrics?.calls.leaves1h ?? 0) / Math.max(1, metrics?.calls.joins1h ?? 0)) * 100)
    : "n/a"

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-balance">{t("dashboard.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t("dashboard.subtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge variant={isLive ? "live" : "idle"} pulse={isLive}>
            {isLive ? t("common.live") : t("common.offline")}
          </StatusBadge>
          <span className="text-xs text-muted-foreground font-mono">{nodeLabel}</span>
        </div>
      </div>

      <div className="rounded-2xl bg-card ring-1 ring-border p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-semibold">{t("dashboard.ops.title")}</h2>
            <p className="text-xs text-muted-foreground mt-1">{t("dashboard.ops.subtitle")}</p>
          </div>
          <StatusBadge variant={callHealth === t("dashboard.ops.health.needsAttention") ? "ending" : isLive ? "live" : "idle"} pulse={isLive}>
            {callHealth}
          </StatusBadge>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <CompactStat icon={Headphones} label={t("dashboard.ops.liveCalls")} value={metrics?.calls.active ?? 0} hint={`${live?.participants ?? 0} ${t("dashboard.ops.liveCallsHint")}`} />
          <CompactStat icon={PhoneCall} label={t("dashboard.ops.finished")} value={metrics?.calls.finished ?? 0} hint={`${answerFlow} ${t("dashboard.ops.finishedHint")}`} />
          <CompactStat icon={Clock4} label={t("dashboard.ops.avgHandleTime")} value={formatDuration(metrics?.calls.avgDurationSec ?? 0)} hint={t("dashboard.ops.avgHandleTimeHint")} />
          <CompactStat icon={WalletCards} label={t("dashboard.ops.recordings")} value={live?.recordings ?? 0} hint={t("dashboard.ops.recordingsHint")} />
        </div>
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-2 gap-3">
          <SignalTile label={t("dashboard.ops.customerLoad")} value={`${live?.activeRooms ?? 0} ${t("dashboard.ops.customerLoadValue")}`} detail={`${live?.participants ?? 0} ${t("dashboard.ops.customerLoadDetail")}`} tone={(live?.participants ?? 0) > 0 ? "good" : "neutral"} />
          <SignalTile label={t("dashboard.ops.issuePressure")} value={`${metrics?.logs.error1h ?? 0} ${t("dashboard.ops.issuePressureValue")}`} detail={`${metrics?.logs.warn1h ?? 0} ${t("dashboard.ops.issuePressureDetail")}`} tone={(metrics?.logs.error1h ?? 0) > 0 ? "bad" : (metrics?.logs.warn1h ?? 0) > 0 ? "warn" : "good"} />
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button asChild size="sm"><Link href="/dialer"><PhoneCall className="size-4" /> {t("dashboard.nav.dialer")}</Link></Button>
          <Button asChild size="sm" variant="outline"><Link href="/calls"><Headphones className="size-4" /> {t("dashboard.nav.callCrm")}</Link></Button>
          <Button asChild size="sm" variant="outline"><Link href="/customers"><Users className="size-4" /> {t("dashboard.nav.customers")}</Link></Button>
          <Button asChild size="sm" variant="outline"><Link href="/monitoring"><Gauge className="size-4" /> {t("dashboard.nav.monitoring")}</Link></Button>
        </div>
      </div>

      <div className="rounded-2xl bg-card ring-1 ring-border p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold">{t("dashboard.activity")}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{t("dashboard.activity.subtitle")}</p>
          </div>
          <Button asChild variant="ghost" size="sm" className="gap-1 text-xs">
            <Link href="/rooms">
              {t("common.viewAll")} <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>
        <ul className="space-y-1.5">
          {rooms.length === 0 && (
            <li className="text-xs text-muted-foreground px-3 py-2">{t("dashboard.activity.empty")}</li>
          )}
          {rooms.map((r) => (
            <li key={r.id} className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-accent/60 transition">
              <div className="size-7 rounded-lg bg-primary/10 ring-1 ring-primary/20 grid place-items-center">
                <Globe2 className="size-3.5 text-primary" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium truncate">{r.name}</div>
                <div className="text-[11px] text-muted-foreground font-mono">
                  {r.region} • {r.participants} {t("dashboard.activity.peers")} • {formatDuration(r.durationSeconds)}
                </div>
              </div>
              <StatusBadge variant={r.status === "live" ? "live" : r.status === "ending" ? "ending" : "idle"} pulse={r.status === "live"}>
                {r.status}
              </StatusBadge>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
