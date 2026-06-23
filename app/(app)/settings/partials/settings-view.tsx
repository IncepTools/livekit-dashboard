"use client"

import { useState } from "react"
import { RefreshCw, RotateCw, Heart, Webhook, Server, KeyRound, Link2, Phone } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { StatusBadge } from "@/components/shared/status-badge"
import { TokensView } from "@/app/(app)/tokens/partials/tokens-view"
import { useConfig } from "@/hooks/useConfig"
import { useI18n } from "@/lib/i18n"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { STATUS_STYLES, STATUS_LABEL_KEYS, LIVEKIT_WEBHOOK_PATH, SIP_WEBHOOK_PATH } from "../settings.constants"
import { buildWebhookUrl } from "../settings.utils"
import { Stat } from "./stat"
import { EndpointRow } from "./endpoint-row"
import { EnvLine } from "./env-line"

export function SettingsView() {
  const { t } = useI18n()
  const { config, loading, error, refetch } = useConfig()
  const [testing, setTesting] = useState(false)

  const livekitHook = buildWebhookUrl(LIVEKIT_WEBHOOK_PATH)
  const sipHook = buildWebhookUrl(SIP_WEBHOOK_PATH)

  async function testConnection() {
    setTesting(true)
    try {
      await refetch()
      toast.success(t("settings.connection.rechecked"))
    } catch {
      toast.error(t("settings.connection.testFailed"))
    } finally {
      setTesting(false)
    }
  }

  function copy(text: string) {
    navigator.clipboard.writeText(text)
      .then(() => toast.success(t("settings.webhooks.urlCopied")))
      .catch(() => toast.error(t("settings.webhooks.copyFailed")))
  }

  const status = config?.connectionStatus || "unknown"
  const info = STATUS_STYLES[status]
  const StatusIcon = info.icon

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight">{t("settings.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t("settings.subtitle")}</p>
        </div>
        <Button variant="outline" size="sm" onClick={refetch}><RefreshCw className="size-4" /> {t("common.refresh")}</Button>
      </div>

      {/* Connection */}
      <div className="rounded-xl bg-card ring-1 ring-border p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-base font-semibold">{t("settings.connection.title")}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">{t("settings.connection.subtitle")}</p>
          </div>
          <Button variant="outline" size="sm" onClick={testConnection} disabled={testing || loading}>
            {testing ? <RotateCw className="size-4 animate-spin" /> : <Heart className="size-4" />}
            {testing ? t("settings.connection.testing") : t("settings.connection.test")}
          </Button>
        </div>

        {error && <div className="p-4 bg-destructive/10 ring-1 ring-destructive/20 rounded-lg text-sm text-destructive">{error}</div>}
        {loading && <div className="p-4 bg-muted/50 rounded-lg text-sm text-muted-foreground">{t("settings.connection.loading")}</div>}
        {config && (
          <div className="rounded-xl bg-accent/30 ring-1 ring-border p-4">
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex items-center gap-3">
                <div className={cn("size-10 rounded-xl ring-1 grid place-items-center", info.bg, info.ring)}>
                  <StatusIcon className={cn("size-5", info.color)} />
                </div>
                <div>
                  <div className="text-sm font-semibold">{t(STATUS_LABEL_KEYS[status])}</div>
                  <div className="text-[11px] text-muted-foreground font-mono">{config.url || t("settings.connection.noUrl")}</div>
                </div>
              </div>
              <StatusBadge variant={config.connectionStatus === "connected" ? "healthy" : "degraded"} pulse={config.connectionStatus === "connected"}>
                {config.connectionStatus === "connected" ? t("common.healthy") : t("settings.connection.unhealthy")}
              </StatusBadge>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <Stat label={t("common.region")} value={config.region} mono />
              <Stat label={t("settings.connection.apiKey")} value={config.hasApiKey ? t("settings.connection.set") : t("settings.connection.missing")} />
              <Stat label={t("settings.connection.apiSecret")} value={config.hasApiSecret ? t("settings.connection.set") : t("settings.connection.missing")} />
              <Stat label={t("settings.connection.activeRooms")} value={config.roomCount ?? "—"} />
            </div>
          </div>
        )}
      </div>

      <Tabs defaultValue="webhooks">
        <TabsList className="bg-card ring-1 ring-border flex-wrap h-auto">
          <TabsTrigger value="webhooks"><Webhook className="size-4" /> {t("settings.tabs.webhooks")}</TabsTrigger>
          <TabsTrigger value="environment"><Server className="size-4" /> {t("settings.tabs.environment")}</TabsTrigger>
          <TabsTrigger value="tokens"><KeyRound className="size-4" /> {t("settings.tabs.tokens")}</TabsTrigger>
        </TabsList>

        <TabsContent value="webhooks" className="mt-4">
          <div className="rounded-xl bg-card ring-1 ring-border p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold">{t("settings.webhooks.title")}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{t("settings.webhooks.subtitle")}</p>
            </div>
            <EndpointRow icon={Link2} title={t("settings.webhooks.livekitTitle")} desc={t("settings.webhooks.livekitDesc")} url={livekitHook} onCopy={() => copy(livekitHook)} />
            <EndpointRow icon={Phone} title={t("settings.webhooks.sipTitle")} desc={t("settings.webhooks.sipDesc")} url={sipHook} onCopy={() => copy(sipHook)} />
            <div className="rounded-xl bg-accent/30 ring-1 ring-border p-4 text-xs text-muted-foreground space-y-1">
              <p>{t("settings.webhooks.noteEvents")}</p>
              <p>{t("settings.webhooks.notePayloadPrefix")} <code className="font-mono">GET</code> {t("settings.webhooks.notePayloadSuffix")}</p>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="environment" className="mt-4">
          <div className="rounded-xl bg-card ring-1 ring-border p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold">{t("settings.environment.title")}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{t("settings.environment.subtitle")}</p>
            </div>
            <div className="rounded-xl bg-background ring-1 ring-border p-4 font-mono text-[11px] space-y-1.5">
              <EnvLine name="LIVEKIT_URL" value={config?.url || t("settings.environment.notSet")} />
              <EnvLine name="LIVEKIT_CLIENT_URL" value={config?.clientUrl || t("settings.environment.derivedUrl")} />
              <EnvLine name="LIVEKIT_CLIENT_SIGNAL_PATH" value={config?.clientSignalPath || t("settings.environment.auto")} />
              <EnvLine name="LIVEKIT_API_KEY" value={config?.hasApiKey ? t("settings.environment.secretSet") : t("settings.environment.notSet")} />
              <EnvLine name="LIVEKIT_API_SECRET" value={config?.hasApiSecret ? t("settings.environment.secretSet") : t("settings.environment.notSet")} />
              <EnvLine name="LIVEKIT_REGION" value={config?.region || t("settings.environment.auto")} />
            </div>
            <p className="text-xs text-muted-foreground">{t("settings.environment.changeNotePrefix")} <code className="font-mono">.env</code> {t("settings.environment.changeNoteSuffix")}</p>
          </div>
        </TabsContent>

        <TabsContent value="tokens" className="mt-4">
          <div className="rounded-xl bg-card ring-1 ring-border p-6">
            <div className="mb-4">
              <h3 className="text-base font-semibold">{t("settings.tokens.title")}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{t("settings.tokens.subtitle")}</p>
            </div>
            <TokensView embedded />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
