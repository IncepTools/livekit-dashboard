import type { LucideIcon } from "lucide-react"
import { Copy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/lib/i18n"

export function EndpointRow({
  icon: Icon,
  title,
  desc,
  url,
  onCopy,
}: {
  icon: LucideIcon
  title: string
  desc: string
  url: string
  onCopy: () => void
}) {
  const { t } = useI18n()
  return (
    <div className="flex items-center gap-3 rounded-xl bg-accent/30 ring-1 ring-border p-4">
      <div className="size-9 rounded-xl bg-primary/15 ring-1 ring-primary/20 grid place-items-center shrink-0">
        <Icon className="size-4 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold">{title}</div>
        <div className="text-[11px] text-muted-foreground">{desc}</div>
        <div className="text-[11px] text-muted-foreground font-mono truncate mt-0.5">{url}</div>
      </div>
      <Button variant="outline" size="sm" onClick={onCopy}><Copy className="size-4" /> {t("common.copy")}</Button>
    </div>
  )
}
