import { cn } from "@/lib/utils"

export function MiniMetric({
  icon: Icon,
  label,
  value,
  detail,
  tone = "default",
}: {
  icon: React.ElementType
  label: string
  value: string
  detail: string
  tone?: "default" | "live"
}) {
  return (
    <div className="rounded-xl bg-card ring-1 ring-border p-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
        <div className={cn("size-7 rounded-lg grid place-items-center ring-1", tone === "live" ? "bg-success/10 ring-success/20" : "bg-primary/10 ring-primary/20")}>
          <Icon className={cn("size-3.5", tone === "live" ? "text-success" : "text-primary")} />
        </div>
      </div>
      <div className="mt-2 text-xl font-semibold tabular-nums">{value}</div>
      <div className="mt-0.5 text-xs text-muted-foreground">{detail}</div>
    </div>
  )
}
