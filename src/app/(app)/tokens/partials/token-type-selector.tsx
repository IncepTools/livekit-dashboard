"use client"

import { Label } from "@/components/ui/label"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { TOKEN_TYPES, TYPE_HINT_KEYS, TYPE_LABEL_KEYS } from "../tokens.constants"
import type { TokenType } from "../tokens.types"

export function TokenTypeSelector({ type, onSelect }: { type: TokenType; onSelect: (next: TokenType) => void }) {
  const { t } = useI18n()
  return (
    <div className="space-y-2">
      <Label>{t("tokens.type")}</Label>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {TOKEN_TYPES.map((tt) => (
          <button
            key={tt}
            type="button"
            onClick={() => onSelect(tt)}
            className={cn(
              "rounded-xl ring-1 px-3 py-2.5 text-start transition",
              type === tt ? "ring-primary bg-primary/10" : "ring-border bg-accent/30 hover:bg-accent/60",
            )}
          >
            <div className="text-sm font-semibold">{t(TYPE_LABEL_KEYS[tt])}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">{t(TYPE_HINT_KEYS[tt])}</div>
          </button>
        ))}
      </div>
    </div>
  )
}
