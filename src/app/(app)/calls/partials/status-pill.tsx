import { cn } from "@/lib/utils"

export function StatusPill({ value, styles, title }: { value: string; styles: Record<string, string>; title?: string }) {
  return (
    <span className={cn("text-[11px] font-semibold px-2 py-0.5 rounded-md ring-1 whitespace-nowrap", styles[value] || styles.normal || styles.created)} title={title}>
      {value}
    </span>
  )
}
