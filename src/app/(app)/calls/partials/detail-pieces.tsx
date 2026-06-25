"use client"

import Link from "next/link"
import { ArrowLeft, AlertTriangle } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { fmtMoney, fmtMs } from "@/lib/call-format"
import { useI18n } from "@/lib/i18n"

export function BackLink() {
  const { t } = useI18n()
  return (
    <Link href="/calls" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" /> {t("calls.detail.back")}
    </Link>
  )
}

export function HeaderStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="text-base font-semibold tabular-nums">{value}</div>
    </div>
  )
}

export function InfoCard({ icon: Icon, title, rows, mono }: { icon: React.ElementType; title: string; rows: Array<[string, string]>; mono?: boolean }) {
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

export function CostCell({ icon: Icon, label, amount, time, vendor, currency }: { icon: React.ElementType; label: string; amount: number | null; time: number | null; vendor: string | null; currency: string }) {
  return (
    <div className="rounded-lg bg-background/50 ring-1 ring-border p-2 min-h-[78px]">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold"><Icon className="size-3.5 text-primary" /> {label}</div>
      <div className="mt-1 text-xs tabular-nums">{fmtMoney(amount, currency)}</div>
      <div className="text-[11px] text-muted-foreground tabular-nums">{fmtMs(time)}</div>
      <div className="text-[11px] text-muted-foreground truncate" title={vendor || undefined}>{vendor || "-"}</div>
    </div>
  )
}

export function SectionTitle({ icon: Icon, title }: { icon: React.ElementType; title: string }) {
  return <div className="flex items-center gap-2 text-sm font-semibold"><Icon className="size-4 text-primary" /> {title}</div>
}

export function Signal({ label, value, tone }: { label: string; value: string; tone: "good" | "bad" | "neutral" }) {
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

export function JsonBlock({ title, value }: { title: string; value: unknown }) {
  return (
    <div className="space-y-2">
      <SectionTitle icon={AlertTriangle} title={title} />
      <pre className="max-h-72 overflow-auto rounded-xl bg-muted/40 ring-1 ring-border p-3 text-[11px] leading-5 text-muted-foreground">
        {JSON.stringify(value ?? null, null, 2)}
      </pre>
    </div>
  )
}

export function FieldInput({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  )
}

export function FieldArea({ label, value, onChange, className }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">{label}</Label>
      <Textarea className={className} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

export function FieldSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[] }) {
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
