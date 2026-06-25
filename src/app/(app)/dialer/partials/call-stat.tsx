import { type ComponentType } from "react"
import { cn } from "@/lib/utils"

export function CallStat({
  icon: Icon,
  label,
  value,
  tone = "default",
}: {
  icon: ComponentType<{ className?: string }>
  label: string
  value: string
  tone?: "default" | "success" | "danger" | "muted"
}) {
  const toneClass = tone === "success"
    ? "text-success"
    : tone === "danger"
      ? "text-destructive"
      : tone === "muted"
        ? "text-muted-foreground"
        : "text-foreground"

  return (
    <div className="min-w-20 rounded-lg bg-accent/30 px-3 py-2 ring-1 ring-border">
      <div className="flex items-center justify-end gap-1 text-[11px] text-muted-foreground">
        <Icon className="size-3" />
        {label}
      </div>
      <div className={cn("mt-0.5 truncate text-sm font-semibold tabular-nums", toneClass)}>{value}</div>
    </div>
  )
}
