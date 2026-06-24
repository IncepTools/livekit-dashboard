"use client"

import Link from "next/link"
import {
  Phone,
  ExternalLink,
  UserRound,
  Save,
  RotateCcw,
  Wifi,
  WifiOff,
  Headphones,
  Clock3,
  ClipboardList,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { statusStyles, PRIORITY_OPTIONS } from "@/lib/call-format"
import { LiveKitCallSession, type CallSessionSnapshot } from "@/components/shared/livekit-call-session"
import { useI18n } from "@/lib/i18n"
import type { ActiveCall } from "../dialer.types"
import { DISPOSITIONS } from "../dialer.constants"
import { clock, audioLabelFor } from "../dialer.utils"
import { CallStat } from "./call-stat"

export function CallConsole({
  call, status, ended, roomSessionOpen,
  onHangup, onRemoved, agentIdentity, agentDisplayName, sessionSnapshot, onSessionChange, disposition, setDisposition, priority, setPriority,
  notes, setNotes, onSave, onReset, saving, customerName, setCustomerName,
}: {
  call: ActiveCall; status: string; ended: boolean; roomSessionOpen: boolean
  onHangup: () => void; onRemoved?: () => void; agentIdentity: string; agentDisplayName?: string; sessionSnapshot: CallSessionSnapshot | null
  onSessionChange: (snapshot: CallSessionSnapshot) => void
  disposition: string; setDisposition: (v: string) => void; priority: string; setPriority: (v: string) => void
  notes: string; setNotes: (v: string) => void; onSave: () => void; onReset: () => void; saving: boolean
  customerName: string; setCustomerName: (v: string) => void
}) {
  const { t } = useI18n()
  const sessionStatus = sessionSnapshot?.status || "idle"
  const sessionDuration = sessionSnapshot?.duration || 0
  const participantCount = sessionSnapshot?.participants.length || 0
  const audioLabel = t(audioLabelFor(sessionStatus))
  const showDisconnectAsError = status === "failed" || status === "dropped"
  const callError = call.error || (showDisconnectAsError ? call.disconnectReason : null)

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
                <h2 className="truncate text-xl font-semibold">{call.customerName || call.toNumber || t("dialer.console.outboundCall")}</h2>
                <span className={cn("rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize ring-1", statusStyles[status] || statusStyles.created)}>{status}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span className="font-mono">{call.toNumber || t("dialer.console.unknownNumber")}</span>
                {call.room && <span className="truncate font-mono text-xs">{call.room}</span>}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-end">
            <CallStat icon={Clock3} label={t("common.duration")} value={clock(sessionDuration)} />
            <CallStat icon={sessionStatus === "connected" ? Wifi : WifiOff} label={t("dialer.console.audio")} value={audioLabel} tone={sessionStatus === "connected" ? "success" : sessionStatus === "failed" ? "danger" : "muted"} />
            <CallStat icon={Headphones} label={t("dialer.console.people")} value={String(participantCount)} />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="rounded-xl bg-card p-5 ring-1 ring-border">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-medium uppercase text-muted-foreground">{t("dialer.console.voiceChannel")}</div>
              <h3 className="text-base font-semibold">{t("dialer.console.liveRoom")}</h3>
            </div>
            {ended ? (
              <Button size="sm" variant="outline" onClick={onReset}>
                <RotateCcw className="size-4" />
                {t("dialer.console.newCall")}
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
              displayName={agentDisplayName || t("dialer.console.agent")}
              enabled={roomSessionOpen}
              connectKey={call.id}
              initialMicEnabled
              compact
              variant="embedded"
              title={t("dialer.console.agentAudio")}
              subtitle={call.room}
              statusLabel={status}
              onSessionChange={onSessionChange}
              onRemoved={onRemoved}
              onHangup={ended ? undefined : onHangup}
            />
          ) : ended ? (
            <div className="grid min-h-44 place-items-center rounded-lg border border-dashed border-border text-center">
              <div>
                <div className="mx-auto grid size-10 place-items-center rounded-lg bg-muted text-muted-foreground">
                  <Phone className="size-4" />
                </div>
                <div className="mt-2 text-sm font-medium">{t("dialer.console.callEnded")}</div>
                <div className="text-xs text-muted-foreground">{t("dialer.console.wrapUpHint")}</div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-3 text-sm text-warning">
              {t(status === "ringing" ? "dialer.console.waitingForAnswer" : "dialer.console.noRoomYet")}
            </div>
          )}
        </section>

        <section className="rounded-xl bg-card p-5 ring-1 ring-border">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2">
              <ClipboardList className="size-4 text-primary" />
              <span className="text-sm font-semibold">{ended ? t("dialer.wrap.wrapUp") : t("dialer.wrap.liveNotes")}</span>
            </div>
            <Link href={`/calls/${call.id}`} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              {t("dialer.wrap.crm")} <ExternalLink className="size-3" />
            </Link>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">{t("dialer.field.customer")}</Label>
              <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder={t("dialer.field.customerName")} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">{t("dialer.wrap.disposition")}</Label>
                <Select value={disposition || "none"} onValueChange={(v) => setDisposition(v === "none" ? "" : v)}>
                  <SelectTrigger><SelectValue placeholder={t("dialer.wrap.select")} /></SelectTrigger>
                  <SelectContent>
                    {DISPOSITIONS.map((d) => <SelectItem key={d || "none"} value={d || "none"}>{d ? t(`dialer.disposition.${d}`) : "-"}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">{t("dialer.wrap.priority")}</Label>
                <Select value={priority} onValueChange={setPriority}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{PRIORITY_OPTIONS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("dialer.wrap.notesPlaceholder")} className="min-h-32" />
            <div className="flex justify-end gap-2">
              {ended && <Button variant="ghost" onClick={onReset}>{t("dialer.wrap.discard")}</Button>}
              <Button onClick={onSave} disabled={saving}>
                <Save className="size-4" />
                {saving ? t("dialer.wrap.saving") : ended ? t("dialer.wrap.saveClose") : t("dialer.wrap.saveNotes")}
              </Button>
            </div>
            {roomSessionOpen && <p className="text-center text-[11px] text-muted-foreground">{t("dialer.wrap.roomOpenHint")}</p>}
          </div>
        </section>
      </div>
    </div>
  )
}
