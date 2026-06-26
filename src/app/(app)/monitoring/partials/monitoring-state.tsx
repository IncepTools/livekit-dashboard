"use client"

import { useI18n } from "@/lib/i18n"

/** Shared loading / error rendering for the monitoring sub-pages. */
export function MonitoringState({ loading, error }: { loading: boolean; error: string | null }) {
  const { t } = useI18n()
  if (error) {
    return (
      <div className="rounded-2xl bg-destructive/10 ring-1 ring-destructive/20 p-6 text-destructive">
        <p className="font-medium">{t("monitoring.state.errorTitle")}</p>
        <p className="text-sm mt-1">{error}</p>
      </div>
    )
  }
  if (loading) {
    return <div className="h-32 flex items-center justify-center text-muted-foreground">{t("monitoring.state.loading")}</div>
  }
  return null
}
