import { BarChart3, Cpu, Headphones, Router, ShieldCheck, Users } from "lucide-react"
import type { ElementType } from "react"

export interface TabConfig {
  value: string
  labelKey: string
  icon: ElementType
}

export const MONITORING_TABS: TabConfig[] = [
  { value: "overview", labelKey: "monitoring.tab.overview", icon: BarChart3 },
  { value: "technical", labelKey: "monitoring.tab.technical", icon: Cpu },
  { value: "sip", labelKey: "monitoring.tab.sip", icon: Router },
  { value: "calls", labelKey: "monitoring.tab.calls", icon: Headphones },
  { value: "agents", labelKey: "monitoring.tab.agents", icon: Users },
  { value: "other", labelKey: "monitoring.tab.other", icon: ShieldCheck },
]
