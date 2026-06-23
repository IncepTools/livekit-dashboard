import { CheckCircle2, XCircle, AlertCircle } from "lucide-react"
import type { ConnectionStatus, StatusStyle } from "./settings.types"

export const STATUS_STYLES: Record<ConnectionStatus, StatusStyle> = {
  connected: { icon: CheckCircle2, color: "text-success", bg: "bg-success/10", ring: "ring-success/20" },
  error: { icon: XCircle, color: "text-destructive", bg: "bg-destructive/10", ring: "ring-destructive/20" },
  not_configured: { icon: AlertCircle, color: "text-warning", bg: "bg-warning/10", ring: "ring-warning/20" },
  unknown: { icon: AlertCircle, color: "text-muted-foreground", bg: "bg-muted", ring: "ring-border" },
}

export const STATUS_LABEL_KEYS: Record<ConnectionStatus, string> = {
  connected: "settings.status.connected",
  error: "settings.status.error",
  not_configured: "settings.status.notConfigured",
  unknown: "settings.status.unknown",
}

export const LIVEKIT_WEBHOOK_PATH = "/api/webhooks/livekit"
export const SIP_WEBHOOK_PATH = "/api/webhooks/livekit-sip"
