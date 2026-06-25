"use client"

import { useMemo, useState } from "react"
import { RefreshCw, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useI18n } from "@/lib/i18n"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { DEFAULT_GRANTS, EXPIRY_OPTIONS, PRESETS } from "../tokens.constants"
import type { Grants, TokenType } from "../tokens.types"
import { buildPayload, isMetadataValid } from "../tokens.utils"
import { TokenTypeSelector } from "./token-type-selector"
import { PermissionGroups } from "./permission-groups"
import { TokenOutput } from "./token-output"

export function TokensView({ embedded = false }: { embedded?: boolean } = {}) {
  const { t } = useI18n()
  const [type, setType] = useState<TokenType>("publisher")
  const [room, setRoom] = useState("support-room")
  const [identity, setIdentity] = useState("agent-1")
  const [name, setName] = useState("Support Agent")
  const [exp, setExp] = useState("3600")
  const [metadata, setMetadata] = useState('{"tier":"pro"}')
  const [grants, setGrants] = useState<Grants>({ ...DEFAULT_GRANTS, ...PRESETS.publisher })
  const [token, setToken] = useState("")
  const [reveal, setReveal] = useState(true)
  const [loading, setLoading] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)

  const metadataValid = useMemo(() => isMetadataValid(metadata), [metadata])

  function applyType(next: TokenType) {
    setType(next)
    if (next === "custom") { setShowAdvanced(true); return }
    setGrants({ ...DEFAULT_GRANTS, ...PRESETS[next] })
    setShowAdvanced(next === "admin" || next === "sip")
  }

  const setGrant = <K extends keyof Grants>(key: K, value: Grants[K]) => setGrants((g) => ({ ...g, [key]: value }))

  function toggleSource(source: string, on: boolean) {
    setGrants((g) => ({
      ...g,
      canPublishSources: on ? [...new Set([...g.canPublishSources, source])] : g.canPublishSources.filter((s) => s !== source),
    }))
  }

  const payload = useMemo(
    () => buildPayload({ identity, name, exp, room, grants, metadata }),
    [identity, name, exp, room, grants, metadata],
  )

  async function generate() {
    if (!identity.trim()) return toast.error(t("tokens.error.identityRequired"))
    if (!metadataValid) return toast.error(t("tokens.error.metadataInvalid"))
    setLoading(true)
    try {
      const res = await fetch("/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identity: identity.trim(),
          room: room.trim() || undefined,
          name: name.trim() || undefined,
          metadata: metadata.trim() || undefined,
          ttlSeconds: Number(exp),
          ...grants,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      setToken(data.token)
      setReveal(true)
      toast.success(t("tokens.toast.generated"))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("tokens.error.generateFailed"))
    } finally {
      setLoading(false)
    }
  }

  function copy(text: string, label: string) {
    navigator.clipboard.writeText(text).then(() => toast.success(label + " " + t("common.copied"))).catch(() => toast.error(t("tokens.toast.copyFailed")))
  }

  return (
    <div className="space-y-5">
      {!embedded && (
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight">{t("tokens.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t("tokens.subtitle")}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Form */}
        <div className="lg:col-span-3 rounded-xl bg-card ring-1 ring-border p-6 space-y-5">
          <TokenTypeSelector type={type} onSelect={applyType} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="identity">{t("tokens.identity")}</Label>
              <Input id="identity" value={identity} onChange={(e) => setIdentity(e.target.value)} className="font-mono" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="name">{t("tokens.displayName")}</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="room">{t("tokens.room")} <span className="text-muted-foreground font-normal">({t("tokens.optional")})</span></Label>
              <Input id="room" value={room} onChange={(e) => setRoom(e.target.value)} className="font-mono" placeholder={t("tokens.roomPlaceholder")} />
            </div>
            <div className="space-y-2">
              <Label>{t("tokens.expires")}</Label>
              <Select value={exp} onValueChange={setExp}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {EXPIRY_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>{t(opt.labelKey)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="meta">{t("tokens.metadata")}</Label>
            <Textarea id="meta" value={metadata} onChange={(e) => setMetadata(e.target.value)} className={cn("font-mono text-xs min-h-20", !metadataValid && "ring-1 ring-destructive")} />
            {!metadataValid && <p className="text-[11px] text-destructive">{t("tokens.invalidJson")}</p>}
          </div>

          <PermissionGroups
            grants={grants}
            setGrant={setGrant}
            toggleSource={toggleSource}
            showAdvanced={showAdvanced}
            onToggleAdvanced={() => setShowAdvanced((v) => !v)}
          />

          <Button onClick={generate} size="lg" className="w-full" disabled={loading}>
            {loading ? <RefreshCw className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            {t("tokens.generate")}
          </Button>
        </div>

        {/* Output */}
        <TokenOutput
          token={token}
          exp={exp}
          reveal={reveal}
          onToggleReveal={() => setReveal((v) => !v)}
          onCopyToken={() => copy(token, t("tokens.output.tokenLabel"))}
          onCopyPayload={() => copy(JSON.stringify(payload, null, 2), t("tokens.output.payloadLabel"))}
          onRegenerate={generate}
          payload={payload}
        />
      </div>
    </div>
  )
}
