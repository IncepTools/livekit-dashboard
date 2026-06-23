import { cn } from "@/lib/utils"

export function Stat({ label, value, mono }: { label: string; value: string | number; mono?: boolean }) {
  return (
    <div className="rounded-lg bg-background/50 ring-1 ring-border p-2.5">
      <div className="text-muted-foreground">{label}</div>
      <div className={cn("mt-0.5", mono && "font-mono")}>{value}</div>
    </div>
  )
}
