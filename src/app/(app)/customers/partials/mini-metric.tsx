import type React from "react"

export function MiniMetric({ icon: Icon, label, value, detail }: { icon: React.ElementType; label: string; value: string; detail: string }) {
  return (
    <div className="rounded-xl bg-card ring-1 ring-border p-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
        <div className="size-7 rounded-lg bg-primary/10 ring-1 ring-primary/20 grid place-items-center">
          <Icon className="size-3.5 text-primary" />
        </div>
      </div>
      <div className="mt-2 text-xl font-semibold tabular-nums">{value}</div>
      <div className="mt-0.5 text-xs text-muted-foreground">{detail}</div>
    </div>
  )
}
