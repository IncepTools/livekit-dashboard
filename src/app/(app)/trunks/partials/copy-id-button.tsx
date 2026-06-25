"use client"

import { Copy } from "lucide-react"
import { toast } from "sonner"
import { useI18n } from "@/lib/i18n"

export function CopyIdButton({ id }: { id: string }) {
  const { t } = useI18n()
  const copy = () =>
    navigator.clipboard.writeText(id).then(
      () => toast.success(t("trunks.copy.idCopied")),
      () => toast.error(t("trunks.copy.failed")),
    )
  return (
    <button
      onClick={copy}
      className="text-[11px] text-muted-foreground font-mono hover:text-foreground inline-flex items-center gap-1"
    >
      {id} <Copy className="size-3" />
    </button>
  )
}
