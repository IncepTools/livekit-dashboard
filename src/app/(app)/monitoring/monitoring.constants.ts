import { BarChart3, Headphones, ShieldCheck, Users, Server } from "lucide-react"
import type { ElementType } from "react"

export interface TabConfig {
  href: string
  labelKey: string
  icon: ElementType
}

export const MONITORING_TABS: TabConfig[] = [
  { href: "/monitoring/livekit", labelKey: "monitoring.tab.livekit", icon: BarChart3 },
  { href: "/monitoring/calls", labelKey: "monitoring.tab.calls", icon: Headphones },
  { href: "/monitoring/agents", labelKey: "monitoring.tab.agents", icon: Users },
  { href: "/monitoring/other", labelKey: "monitoring.tab.other", icon: ShieldCheck },
  { href: "/monitoring/system", labelKey: "monitoring.tab.system", icon: Server },
]
