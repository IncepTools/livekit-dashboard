import { type ComponentType } from "react"
import { cn } from "@/lib/utils"

export function AgentMetric({
  icon: Icon,
  label,
  value,
  detail,
  tone = "default",
}: {
  icon: ComponentType<{ className?: string }>
  label: string
  value: string
  detail?: string
  tone?: "default" | "success" | "danger" | "muted"
}) {
  const toneClass = tone === "success"
    ? "text-success bg-success/10 ring-success/20"
    : tone === "danger"
      ? "text-destructive bg-destructive/10 ring-destructive/20"
      : tone === "muted"
        ? "text-muted-foreground bg-muted/40 ring-border"
        : "text-primary bg-primary/10 ring-primary/20"

  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl bg-card px-4 py-3 ring-1 ring-border">
      <div className={cn("grid size-9 shrink-0 place-items-center rounded-lg ring-1", toneClass)}>
        <Icon className="size-4" />
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-medium uppercase text-muted-foreground">{label}</div>
        <div className="truncate text-sm font-semibold capitalize">{value}</div>
        {detail && <div className="truncate text-[11px] text-muted-foreground">{detail}</div>}
      </div>
    </div>
  )
}
