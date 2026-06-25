import type { LucideIcon } from "lucide-react"

export type ConnectionStatus = "connected" | "error" | "not_configured" | "unknown"

export interface StatusStyle {
  icon: LucideIcon
  color: string
  bg: string
  ring: string
}
