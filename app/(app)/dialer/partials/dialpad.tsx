"use client"

import { Phone, PhoneCall, Delete, Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { normalizeDialNumber } from "@/lib/phone-number"
import { useI18n } from "@/lib/i18n"
import { KEYPAD } from "../dialer.constants"

export function Dialpad({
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
  const { t } = useI18n()
  const validation = normalizeDialNumber(toNumber)

  return (
    <section className="overflow-hidden rounded-xl bg-card ring-1 ring-border">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <div className="text-xs font-medium uppercase text-muted-foreground">{t("dialer.dialpad.console")}</div>
          <h2 className="text-lg font-semibold tracking-tight">{t("dialer.dialpad.readyToDial")}</h2>
        </div>
        <Badge variant="outline" className="gap-1.5">
          <span className={cn("size-2 rounded-full", canCall ? "bg-success" : "bg-muted-foreground/50")} />
          {canCall ? t("dialer.dialpad.ready") : t("dialer.dialpad.waiting")}
        </Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-4 p-5">
          <div className="rounded-xl bg-background/70 p-4 ring-1 ring-border">
            <Label htmlFor="dialer-number" className="text-xs font-medium text-muted-foreground">{t("dialer.dialpad.numberToDial")}</Label>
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
                  aria-label={t("dialer.dialpad.backspace")}
                >
                  <Delete className="size-5" />
                </button>
              )}
            </div>
            {toNumber.trim() && (
              <div className={cn("mt-2 text-center text-xs", validation.ok ? "text-success" : "text-destructive")}>
                {validation.ok ? `${t("dialer.dialpad.dialingAs")} ${validation.value}` : validation.error}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="dialer-customer" className="text-xs font-medium">{t("dialer.field.customer")}</Label>
              <Input id="dialer-customer" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder={t("dialer.field.customerName")} />
            </div>
            <div className="rounded-lg bg-accent/35 px-3 py-2 ring-1 ring-border">
              <div className="text-xs font-medium text-muted-foreground">{t("dialer.dialpad.usingLine")}</div>
              <div className="truncate text-sm font-semibold">{lineName}</div>
              <div className="truncate font-mono text-[11px] text-muted-foreground">{fromNumber}</div>
            </div>
          </div>

          <Button onClick={onCall} disabled={!canCall || placing} size="lg" className="h-14 w-full bg-success text-base text-white hover:bg-success/90">
            {placing ? <Loader2 className="size-5 animate-spin" /> : <PhoneCall className="size-5" />}
            {placing ? t("dialer.dialpad.dialing") : t("dialer.dialpad.startCall")}
          </Button>
        </div>

        <div className="border-t border-border bg-muted/10 p-5 md:border-s md:border-t-0">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-medium uppercase text-muted-foreground">{t("dialer.dialpad.keypad")}</span>
            <Phone className="size-4 text-muted-foreground" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {KEYPAD.map(([key, sub]) => (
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
