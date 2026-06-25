"use client"

import { Copy, KeyRound, Eye, EyeOff, RefreshCw, Braces, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/lib/i18n"

interface TokenOutputProps {
  token: string
  exp: string
  reveal: boolean
  onToggleReveal: () => void
  onCopyToken: () => void
  onCopyPayload: () => void
  onRegenerate: () => void
  payload: unknown
}

export function TokenOutput({ token, exp, reveal, onToggleReveal, onCopyToken, onCopyPayload, onRegenerate, payload }: TokenOutputProps) {
  const { t } = useI18n()
  return (
    <div className="lg:col-span-2 space-y-4">
      <div className="rounded-xl bg-card ring-1 ring-border p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="size-9 rounded-xl bg-primary/15 ring-1 ring-primary/30 grid place-items-center">
              <KeyRound className="size-4 text-primary" />
            </div>
            <div>
              <div className="text-sm font-semibold">{t("tokens.output.jwtTitle")}</div>
              <div className="text-[11px] text-muted-foreground">HS256 · {exp}s {t("tokens.output.expiry")}</div>
            </div>
          </div>
          {token && (
            <Button variant="ghost" size="icon" onClick={onToggleReveal} aria-label={t("tokens.output.toggleReveal")}>
              {reveal ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </Button>
          )}
        </div>

        <div className="rounded-xl bg-background ring-1 ring-border p-3 font-mono text-[11px] break-all min-h-[120px] max-h-48 overflow-auto">
          {token ? (
            reveal ? (
              <span>
                <span className="text-chart-1">{token.split(".")[0]}</span>
                <span className="text-muted-foreground">.</span>
                <span className="text-chart-2">{token.split(".")[1]}</span>
                <span className="text-muted-foreground">.</span>
                <span className="text-chart-3">{token.split(".")[2]}</span>
              </span>
            ) : "•".repeat(180)
          ) : (
            <span className="text-muted-foreground italic">{t("tokens.output.placeholder")}</span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" disabled={!token} onClick={onCopyToken}><Copy className="size-4" /> {t("common.copy")}</Button>
          <Button variant="outline" disabled={!token} onClick={onRegenerate}><RefreshCw className="size-4" /> {t("tokens.output.regenerate")}</Button>
        </div>
      </div>

      <div className="rounded-xl bg-card ring-1 ring-border p-5 space-y-2">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold inline-flex items-center gap-2"><Braces className="size-4 text-primary" /> {t("tokens.output.grantPreview")}</div>
          <Button variant="ghost" size="icon" onClick={onCopyPayload}><Copy className="size-3.5" /></Button>
        </div>
        <pre className="font-mono text-[11px] text-muted-foreground bg-background ring-1 ring-border rounded-xl p-3 overflow-auto max-h-72">
          {JSON.stringify(payload, null, 2)}
        </pre>
        <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1"><ShieldCheck className="size-3" /> {t("tokens.output.signedNote")}</p>
      </div>
    </div>
  )
}
