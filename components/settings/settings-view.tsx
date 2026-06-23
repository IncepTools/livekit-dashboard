"use client"

import { useState } from "react"
import { RefreshCw, RotateCw, Heart, Webhook, CheckCircle2, XCircle, AlertCircle, Copy, Server, KeyRound, Link2, Phone } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { StatusBadge } from "@/components/dashboard/status-badge"
import { TokensView } from "@/components/tokens/tokens-view"
import { useConfig } from "@/hooks/useConfig"
import { useI18n } from "@/lib/i18n"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

const STATUS = {
  connected: { icon: CheckCircle2, color: "text-success", bg: "bg-success/10", ring: "ring-success/20", label: "Connected" },
  error: { icon: XCircle, color: "text-destructive", bg: "bg-destructive/10", ring: "ring-destructive/20", label: "Connection error" },
  not_configured: { icon: AlertCircle, color: "text-warning", bg: "bg-warning/10", ring: "ring-warning/20", label: "Not configured" },
  unknown: { icon: AlertCircle, color: "text-muted-foreground", bg: "bg-muted", ring: "ring-border", label: "Unknown" },
} as const

export function SettingsView() {
  const { t } = useI18n()
  const { config, loading, error, refetch } = useConfig()
  const [testing, setTesting] = useState(false)

  const origin = typeof window !== "undefined" ? window.location.origin : ""
  const livekitHook = `${origin}/api/webhooks/livekit`
  const sipHook = `${origin}/api/webhooks/livekit-sip`

  async function testConnection() {
    setTesting(true)
    try {
      await refetch()
      toast.success("Connection re-checked")
    } catch {
      toast.error("Failed to test connection")
    } finally {
      setTesting(false)
    }
  }

  function copy(text: string, label: string) {
    navigator.clipboard.writeText(text).then(() => toast.success(`${label} copied`)).catch(() => toast.error("Copy failed"))
  }

  const info = STATUS[config?.connectionStatus || "unknown"]
  const StatusIcon = info.icon

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight">{t("settings.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t("settings.subtitle")}</p>
        </div>
        <Button variant="outline" size="sm" onClick={refetch}><RefreshCw className="size-4" /> Refresh</Button>
      </div>

      {/* Connection */}
      <div className="rounded-xl bg-card ring-1 ring-border p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-base font-semibold">Server connection</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Live status of your LiveKit cluster</p>
          </div>
          <Button variant="outline" size="sm" onClick={testConnection} disabled={testing || loading}>
            {testing ? <RotateCw className="size-4 animate-spin" /> : <Heart className="size-4" />}
            {testing ? "Testing..." : "Test connection"}
          </Button>
        </div>

        {error && <div className="p-4 bg-destructive/10 ring-1 ring-destructive/20 rounded-lg text-sm text-destructive">{error}</div>}
        {loading && <div className="p-4 bg-muted/50 rounded-lg text-sm text-muted-foreground">Loading configuration…</div>}
        {config && (
          <div className="rounded-xl bg-accent/30 ring-1 ring-border p-4">
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex items-center gap-3">
                <div className={cn("size-10 rounded-xl ring-1 grid place-items-center", info.bg, info.ring)}>
                  <StatusIcon className={cn("size-5", info.color)} />
                </div>
                <div>
                  <div className="text-sm font-semibold">{info.label}</div>
                  <div className="text-[11px] text-muted-foreground font-mono">{config.url || "No URL configured"}</div>
                </div>
              </div>
              <StatusBadge variant={config.connectionStatus === "connected" ? "healthy" : "degraded"} pulse={config.connectionStatus === "connected"}>
                {config.connectionStatus === "connected" ? "Healthy" : "Unhealthy"}
              </StatusBadge>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <Stat label="Region" value={config.region} mono />
              <Stat label="API key" value={config.hasApiKey ? "✓ Set" : "✗ Missing"} />
              <Stat label="API secret" value={config.hasApiSecret ? "✓ Set" : "✗ Missing"} />
              <Stat label="Active rooms" value={config.roomCount ?? "—"} />
            </div>
          </div>
        )}
      </div>

      <Tabs defaultValue="webhooks">
        <TabsList className="bg-card ring-1 ring-border flex-wrap h-auto">
          <TabsTrigger value="webhooks"><Webhook className="size-4" /> Webhooks</TabsTrigger>
          <TabsTrigger value="environment"><Server className="size-4" /> Environment</TabsTrigger>
          <TabsTrigger value="tokens"><KeyRound className="size-4" /> Access tokens</TabsTrigger>
        </TabsList>

        <TabsContent value="webhooks" className="mt-4">
          <div className="rounded-xl bg-card ring-1 ring-border p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold">Webhook endpoints</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Point your LiveKit project and SIP provider at these URLs. The SIP endpoint accepts the full call/CRM payload.</p>
            </div>
            <EndpointRow icon={Link2} title="LiveKit events" desc="room & participant lifecycle, SIP attributes" url={livekitHook} onCopy={() => copy(livekitHook, "Webhook URL")} />
            <EndpointRow icon={Phone} title="SIP / call CRM" desc="provider callbacks, transcript, costs, recordings" url={sipHook} onCopy={() => copy(sipHook, "Webhook URL")} />
            <div className="rounded-xl bg-accent/30 ring-1 ring-border p-4 text-xs text-muted-foreground space-y-1">
              <p>LiveKit events drive the live calls table (status, numbers, duration).</p>
              <p>Send a <code className="font-mono">GET</code> to the SIP endpoint to see the full documented payload contract (customer, agent, transcript with per-message STT/LLM/TTS cost, recordings, custom fields).</p>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="environment" className="mt-4">
          <div className="rounded-xl bg-card ring-1 ring-border p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold">Environment configuration</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Read-only — set via environment variables and loaded at boot. Secrets are never exposed here.</p>
            </div>
            <div className="rounded-xl bg-background ring-1 ring-border p-4 font-mono text-[11px] space-y-1.5">
              <EnvLine name="LIVEKIT_URL" value={config?.url || "not set"} />
              <EnvLine name="LIVEKIT_CLIENT_URL" value={config?.clientUrl || "derived from LIVEKIT_URL"} />
              <EnvLine name="LIVEKIT_CLIENT_SIGNAL_PATH" value={config?.clientSignalPath || "auto"} />
              <EnvLine name="LIVEKIT_API_KEY" value={config?.hasApiKey ? "•••• set" : "not set"} />
              <EnvLine name="LIVEKIT_API_SECRET" value={config?.hasApiSecret ? "•••• set" : "not set"} />
              <EnvLine name="LIVEKIT_REGION" value={config?.region || "auto"} />
            </div>
            <p className="text-xs text-muted-foreground">To change these, update your <code className="font-mono">.env</code> / deployment secrets and restart the service.</p>
          </div>
        </TabsContent>

        <TabsContent value="tokens" className="mt-4">
          <div className="rounded-xl bg-card ring-1 ring-border p-6">
            <div className="mb-4">
              <h3 className="text-base font-semibold">Access token generator</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Mint signed LiveKit JWTs for clients, agents, or SIP dialers — including SIP admin/call grants.</p>
            </div>
            <TokensView embedded />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}

function Stat({ label, value, mono }: { label: string; value: string | number; mono?: boolean }) {
  return (
    <div className="rounded-lg bg-background/50 ring-1 ring-border p-2.5">
      <div className="text-muted-foreground">{label}</div>
      <div className={cn("mt-0.5", mono && "font-mono")}>{value}</div>
    </div>
  )
}

function EndpointRow({ icon: Icon, title, desc, url, onCopy }: { icon: React.ElementType; title: string; desc: string; url: string; onCopy: () => void }) {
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
      <Button variant="outline" size="sm" onClick={onCopy}><Copy className="size-4" /> Copy</Button>
    </div>
  )
}

function EnvLine({ name, value }: { name: string; value: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-muted-foreground">{name}</span>
      <span className="text-muted-foreground">=</span>
      <span className="truncate">{value}</span>
    </div>
  )
}
