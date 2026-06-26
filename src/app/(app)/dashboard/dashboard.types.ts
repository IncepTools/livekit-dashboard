import type { ElementType } from "react"

export type SignalTone = "good" | "warn" | "bad" | "neutral"

export interface CompactStatProps {
  icon: ElementType
  label: string
  value: string | number
  hint: string
}

export interface SignalTileProps {
  label: string
  value: string
  detail: string
  tone: SignalTone
}
