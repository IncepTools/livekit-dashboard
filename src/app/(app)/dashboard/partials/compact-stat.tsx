import type { CompactStatProps } from "../dashboard.types"

export function CompactStat({ icon: Icon, label, value, hint }: CompactStatProps) {
  return (
    <div className="rounded-xl bg-accent/35 ring-1 ring-border p-4 min-h-[112px]">
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs font-medium text-muted-foreground">{label}</div>
        <div className="size-8 rounded-lg bg-primary/10 ring-1 ring-primary/20 grid place-items-center">
          <Icon className="size-4 text-primary" />
        </div>
      </div>
      <div className="mt-3 text-2xl font-semibold tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{hint}</div>
    </div>
  )
}
