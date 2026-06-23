"use client"

import { useMemo, useState } from "react"
import { Copy, KeyRound, Eye, EyeOff, RefreshCw, Sparkles, ChevronDown, Braces, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useI18n } from "@/lib/i18n"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

const TOKEN_TYPES = ["viewer", "publisher", "admin", "sip", "custom"] as const
type TokenType = typeof TOKEN_TYPES[number]

const PUBLISH_SOURCES = ["camera", "microphone", "screen_share", "screen_share_audio"] as const

interface Grants {
  canPublish: boolean
  canSubscribe: boolean
  canPublishData: boolean
  canPublishSources: string[]
  canUpdateOwnMetadata: boolean
  hidden: boolean
  roomCreate: boolean
  roomList: boolean
  roomAdmin: boolean
  roomRecord: boolean
  ingressAdmin: boolean
  sipAdmin: boolean
  sipCall: boolean
}

const PRESETS: Record<Exclude<TokenType, "custom">, Partial<Grants>> = {
  viewer: { canPublish: false, canSubscribe: true, canPublishData: false, canPublishSources: [], roomRecord: false, roomAdmin: false, sipCall: false, sipAdmin: false },
  publisher: { canPublish: true, canSubscribe: true, canPublishData: true, canPublishSources: ["camera", "microphone"], roomRecord: false, roomAdmin: false, sipCall: false, sipAdmin: false },
  admin: { canPublish: true, canSubscribe: true, canPublishData: true, canPublishSources: [...PUBLISH_SOURCES], canUpdateOwnMetadata: true, roomCreate: true, roomList: true, roomAdmin: true, roomRecord: true, ingressAdmin: true, sipAdmin: true, sipCall: true },
  sip: { canPublish: true, canSubscribe: true, canPublishData: true, canPublishSources: ["microphone"], sipCall: true, sipAdmin: true, roomAdmin: false, roomRecord: false },
}

const DEFAULT_GRANTS: Grants = {
  canPublish: true,
  canSubscribe: true,
  canPublishData: true,
  canPublishSources: ["camera", "microphone"],
  canUpdateOwnMetadata: false,
  hidden: false,
  roomCreate: false,
  roomList: false,
  roomAdmin: false,
  roomRecord: false,
  ingressAdmin: false,
  sipAdmin: false,
  sipCall: false,
}

const TYPE_HINTS: Record<TokenType, string> = {
  viewer: "subscribe only",
  publisher: "publish + subscribe",
  admin: "full room control",
  sip: "SIP agent / dialer",
  custom: "pick grants below",
}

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

  const metadataValid = useMemo(() => {
    if (!metadata.trim()) return true
    try { JSON.parse(metadata); return true } catch { return false }
  }, [metadata])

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

  const payload = useMemo(() => {
    let meta: unknown = undefined
    try { meta = metadata.trim() ? JSON.parse(metadata) : undefined } catch { meta = undefined }
    return {
      identity,
      name: name || undefined,
      ttl: `${exp}s`,
      video: {
        ...(room ? { roomJoin: true, room } : {}),
        canPublish: grants.canPublish,
        canSubscribe: grants.canSubscribe,
        canPublishData: grants.canPublishData,
        ...(grants.canPublishSources.length ? { canPublishSources: grants.canPublishSources } : {}),
        ...(grants.canUpdateOwnMetadata ? { canUpdateOwnMetadata: true } : {}),
        ...(grants.hidden ? { hidden: true } : {}),
        ...(grants.roomCreate ? { roomCreate: true } : {}),
        ...(grants.roomList ? { roomList: true } : {}),
        ...(grants.roomAdmin ? { roomAdmin: true } : {}),
        ...(grants.roomRecord ? { roomRecord: true } : {}),
        ...(grants.ingressAdmin ? { ingressAdmin: true } : {}),
      },
      ...(grants.sipAdmin || grants.sipCall ? { sip: { admin: grants.sipAdmin, call: grants.sipCall } } : {}),
      ...(meta !== undefined ? { metadata: meta } : {}),
    }
  }, [identity, name, exp, room, grants, metadata])

  async function generate() {
    if (!identity.trim()) return toast.error("Identity is required")
    if (!metadataValid) return toast.error("Metadata must be valid JSON")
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
      toast.success("Token generated")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate token")
    } finally {
      setLoading(false)
    }
  }

  function copy(text: string, label: string) {
    navigator.clipboard.writeText(text).then(() => toast.success(`${label} copied`)).catch(() => toast.error("Copy failed"))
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
          <div className="space-y-2">
            <Label>{t("tokens.type")}</Label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {TOKEN_TYPES.map((tt) => (
                <button
                  key={tt}
                  type="button"
                  onClick={() => applyType(tt)}
                  className={cn(
                    "rounded-xl ring-1 px-3 py-2.5 text-start transition",
                    type === tt ? "ring-primary bg-primary/10" : "ring-border bg-accent/30 hover:bg-accent/60",
                  )}
                >
                  <div className="text-sm font-semibold capitalize">{tt}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">{TYPE_HINTS[tt]}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="identity">{t("tokens.identity")}</Label>
              <Input id="identity" value={identity} onChange={(e) => setIdentity(e.target.value)} className="font-mono" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="name">Display name</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="room">{t("tokens.room")} <span className="text-muted-foreground font-normal">(optional)</span></Label>
              <Input id="room" value={room} onChange={(e) => setRoom(e.target.value)} className="font-mono" placeholder="leave blank for service token" />
            </div>
            <div className="space-y-2">
              <Label>{t("tokens.expires")}</Label>
              <Select value={exp} onValueChange={setExp}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="600">10 minutes</SelectItem>
                  <SelectItem value="3600">1 hour</SelectItem>
                  <SelectItem value="21600">6 hours</SelectItem>
                  <SelectItem value="86400">1 day</SelectItem>
                  <SelectItem value="604800">7 days</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="meta">{t("tokens.metadata")}</Label>
            <Textarea id="meta" value={metadata} onChange={(e) => setMetadata(e.target.value)} className={cn("font-mono text-xs min-h-20", !metadataValid && "ring-1 ring-destructive")} />
            {!metadataValid && <p className="text-[11px] text-destructive">Invalid JSON</p>}
          </div>

          {/* Core permissions */}
          <div className="space-y-3 pt-2 border-t border-border">
            <Label>{t("tokens.permissions")}</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <ToggleRow label={t("tokens.canPublish")} checked={grants.canPublish} onChange={(v) => setGrant("canPublish", v)} />
              <ToggleRow label={t("tokens.canSubscribe")} checked={grants.canSubscribe} onChange={(v) => setGrant("canSubscribe", v)} />
              <ToggleRow label={t("tokens.canPublishData")} checked={grants.canPublishData} onChange={(v) => setGrant("canPublishData", v)} />
              <ToggleRow label={t("tokens.recorder")} checked={grants.roomRecord} onChange={(v) => setGrant("roomRecord", v)} />
            </div>

            <button type="button" onClick={() => setShowAdvanced((v) => !v)} className="text-sm font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
              <ChevronDown className={cn("size-3.5 transition", showAdvanced && "rotate-180")} />
              {t("tokens.advancedPermissions")}
            </button>

            {showAdvanced && (
              <div className="space-y-4 pt-3 border-t border-border">
                <div>
                  <div className="text-xs font-semibold mb-2">{t("tokens.publishSources")}</div>
                  <div className="flex flex-wrap gap-2">
                    {PUBLISH_SOURCES.map((source) => {
                      const on = grants.canPublishSources.includes(source)
                      return (
                        <button key={source} type="button" onClick={() => toggleSource(source, !on)}
                          className={cn("rounded-lg px-2.5 py-1 text-xs ring-1 transition", on ? "bg-primary/10 ring-primary text-foreground" : "bg-accent/30 ring-border text-muted-foreground")}>
                          {source}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold mb-2">{t("tokens.roomPermissions")}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <ToggleRow label={t("tokens.roomCreate")} checked={grants.roomCreate} onChange={(v) => setGrant("roomCreate", v)} small />
                    <ToggleRow label={t("tokens.roomList")} checked={grants.roomList} onChange={(v) => setGrant("roomList", v)} small />
                    <ToggleRow label={t("tokens.roomAdmin")} checked={grants.roomAdmin} onChange={(v) => setGrant("roomAdmin", v)} small />
                    <ToggleRow label={t("tokens.hidden")} checked={grants.hidden} onChange={(v) => setGrant("hidden", v)} small />
                    <ToggleRow label="Update own metadata" checked={grants.canUpdateOwnMetadata} onChange={(v) => setGrant("canUpdateOwnMetadata", v)} small />
                    <ToggleRow label="Ingress admin" checked={grants.ingressAdmin} onChange={(v) => setGrant("ingressAdmin", v)} small />
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold mb-2">{t("tokens.sipPermissions")}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <ToggleRow label={t("tokens.sipCall")} checked={grants.sipCall} onChange={(v) => setGrant("sipCall", v)} small />
                    <ToggleRow label={t("tokens.sipAdmin")} checked={grants.sipAdmin} onChange={(v) => setGrant("sipAdmin", v)} small />
                  </div>
                </div>
              </div>
            )}
          </div>

          <Button onClick={generate} size="lg" className="w-full" disabled={loading}>
            {loading ? <RefreshCw className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            {t("tokens.generate")}
          </Button>
        </div>

        {/* Output */}
        <div className="lg:col-span-2 space-y-4">
          <div className="rounded-xl bg-card ring-1 ring-border p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="size-9 rounded-xl bg-primary/15 ring-1 ring-primary/30 grid place-items-center">
                  <KeyRound className="size-4 text-primary" />
                </div>
                <div>
                  <div className="text-sm font-semibold">JWT access token</div>
                  <div className="text-[11px] text-muted-foreground">HS256 · {exp}s expiry</div>
                </div>
              </div>
              {token && (
                <Button variant="ghost" size="icon" onClick={() => setReveal((v) => !v)} aria-label="toggle reveal">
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
                <span className="text-muted-foreground italic">Click generate to issue a signed token.</span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" disabled={!token} onClick={() => copy(token, "Token")}><Copy className="size-4" /> {t("common.copy")}</Button>
              <Button variant="outline" disabled={!token} onClick={generate}><RefreshCw className="size-4" /> Regenerate</Button>
            </div>
          </div>

          <div className="rounded-xl bg-card ring-1 ring-border p-5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold inline-flex items-center gap-2"><Braces className="size-4 text-primary" /> Grant preview</div>
              <Button variant="ghost" size="icon" onClick={() => copy(JSON.stringify(payload, null, 2), "Payload")}><Copy className="size-3.5" /></Button>
            </div>
            <pre className="font-mono text-[11px] text-muted-foreground bg-background ring-1 ring-border rounded-xl p-3 overflow-auto max-h-72">
              {JSON.stringify(payload, null, 2)}
            </pre>
            <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1"><ShieldCheck className="size-3" /> Signed server-side with your API secret.</p>
          </div>
        </div>
      </div>
    </div>
  )
}

function ToggleRow({ label, checked, onChange, small }: { label: string; checked: boolean; onChange: (v: boolean) => void; small?: boolean }) {
  return (
    <label className={cn("flex items-center justify-between rounded-xl bg-accent/30 ring-1 ring-border cursor-pointer", small ? "px-3 py-2" : "px-3 py-2.5")}>
      <span className="text-sm">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  )
}
