"use client"

import { Phone } from "lucide-react"
import { toast } from "sonner"
import { useI18n } from "@/lib/i18n"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { MAX_VISIBLE_NUMBERS } from "../trunks.constants"
import { formatPhone } from "../trunks.utils"

export function NumberChips({ numbers }: { numbers: string[] }) {
  const { t } = useI18n()

  if (!numbers.length) {
    return <span className="text-sm text-muted-foreground">—</span>
  }

  const visible = numbers.slice(0, MAX_VISIBLE_NUMBERS)
  const overflow = numbers.slice(MAX_VISIBLE_NUMBERS)

  const copy = (n: string) =>
    navigator.clipboard.writeText(n).then(
      () => toast.success(t("trunks.copy.numberCopied")),
      () => toast.error(t("trunks.copy.failed")),
    )

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {visible.map((n) => (
        <Tooltip key={n}>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => copy(n)}
              className="group inline-flex items-center gap-1.5 rounded-full bg-muted/60 ring-1 ring-border px-2 py-0.5 text-xs font-medium tabular-nums hover:bg-muted hover:ring-primary/40 transition-colors"
            >
              <Phone className="size-3 text-muted-foreground group-hover:text-primary transition-colors" />
              {formatPhone(n)}
            </button>
          </TooltipTrigger>
          <TooltipContent className="font-mono text-xs">
            {n} · {t("trunks.chips.clickToCopy")}
          </TooltipContent>
        </Tooltip>
      ))}
      {overflow.length > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge variant="outline" className="cursor-default rounded-full text-xs">
              +{overflow.length}
            </Badge>
          </TooltipTrigger>
          <TooltipContent className="font-mono text-xs">
            <div className="flex flex-col gap-0.5">
              {overflow.map((n) => (
                <span key={n}>{n}</span>
              ))}
            </div>
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  )
}
