import type { CallSessionStatus } from "@/components/shared/livekit-call-session"

export function clock(total: number) {
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
}

// Returns an i18n key; resolve via t() at the call site.
export function audioLabelFor(status: CallSessionStatus) {
  if (status === "connected") return "dialer.audio.live"
  if (status === "connecting") return "dialer.audio.joining"
  if (status === "reconnecting") return "dialer.audio.reconnecting"
  if (status === "failed") return "dialer.audio.failed"
  return "dialer.audio.idle"
}
