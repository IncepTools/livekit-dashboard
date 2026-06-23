"use client"

import { PhoneIncoming, PhoneOutgoing, Radio } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { cn } from "@/lib/utils"
import { statusStyles } from "@/lib/call-format"
import { useI18n } from "@/lib/i18n"
import type { LiveCall } from "../dialer.types"

export function LiveCalls({
  calls,
  joiningId,
  onJoin,
}: {
  calls: LiveCall[]
  joiningId: number | null
  onJoin: (call: LiveCall) => void
}) {
  const { t } = useI18n()

  return (
    <section className="overflow-hidden rounded-xl bg-card ring-1 ring-border">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="inline-flex items-center gap-2">
          <span className="relative flex size-2">
            <span className={cn("absolute inline-flex h-full w-full rounded-full opacity-60", calls.length ? "bg-success animate-ping" : "bg-muted-foreground/40")} />
            <span className={cn("relative inline-flex size-2 rounded-full", calls.length ? "bg-success" : "bg-muted-foreground/40")} />
          </span>
          <span className="text-sm font-semibold">{t("dialer.live.title")}</span>
        </div>
        {calls.length > 0 && (
          <span className="rounded bg-success/10 px-1.5 py-0.5 text-[10px] font-semibold text-success ring-1 ring-success/20">{calls.length}</span>
        )}
      </div>
      {calls.length === 0 ? (
        <div className="p-4"><EmptyState icon={Radio} title={t("dialer.live.empty")} description={t("dialer.live.emptyHint")} /></div>
      ) : (
        <ul className="divide-y divide-border">
          {calls.map((c) => {
            const inbound = c.direction === "inbound"
            const label = c.customerName || c.customerPhone || (inbound ? c.fromNumber : c.toNumber) || t("dialer.recent.unknown")
            const number = (inbound ? c.fromNumber : c.toNumber) || c.customerPhone || "-"
            const ringing = c.status === "ringing" || c.status === "created"
            return (
              <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                <div className={cn("grid size-8 shrink-0 place-items-center rounded-lg ring-1", inbound ? "bg-chart-2/10 text-chart-2 ring-chart-2/20" : "bg-primary/10 text-primary ring-primary/20")}>
                  {inbound ? <PhoneIncoming className="size-4" /> : <PhoneOutgoing className="size-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{label}</div>
                  <div className="truncate font-mono text-[11px] text-muted-foreground">{number}</div>
                </div>
                <span className={cn("text-[10px] font-semibold px-1.5 py-0.5 rounded ring-1", statusStyles[c.status] || statusStyles.created)}>{c.status}</span>
                <Button
                  size="sm"
                  variant={ringing && inbound ? "default" : "outline"}
                  disabled={joiningId === c.id || !c.room}
                  onClick={() => onJoin(c)}
                >
                  {inbound && ringing ? t("dialer.live.answer") : t("dialer.live.join")}
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
