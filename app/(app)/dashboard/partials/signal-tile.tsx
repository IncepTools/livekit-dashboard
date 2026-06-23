import type { SignalTileProps } from "../dashboard.types"

export function SignalTile({ label, value, detail, tone }: SignalTileProps) {
  return (
    <div className="rounded-xl bg-accent/30 ring-1 ring-border p-3 min-h-[86px]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">{label}</span>
        <span
          className={
            tone === "good"
              ? "size-2 rounded-full bg-success"
              : tone === "warn"
                ? "size-2 rounded-full bg-warning"
                : tone === "bad"
                  ? "size-2 rounded-full bg-destructive"
                  : "size-2 rounded-full bg-muted-foreground"
          }
        />
      </div>
      <div className="mt-2 text-sm font-semibold truncate">{value}</div>
      <div className="mt-1 text-[11px] text-muted-foreground truncate">{detail}</div>
    </div>
  )
}
