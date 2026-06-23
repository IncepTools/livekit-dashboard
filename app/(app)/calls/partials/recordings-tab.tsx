"use client"

import { Headphones } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/ui/empty-state"
import { type CallRow, recordArray, firstString, firstNumber, fmtDuration } from "@/lib/call-format"
import { useI18n } from "@/lib/i18n"

export function RecordingsTab({ call }: { call: CallRow }) {
  const { t } = useI18n()
  const recordings = recordArray(call.recordings)
  if (!recordings.length) {
    return <EmptyState icon={Headphones} title={t("calls.recordings.emptyTitle")} description={t("calls.recordings.emptyDescription")} />
  }
  return (
    <div className="space-y-3">
      {recordings.map((rec, index) => {
        const url = firstString(rec, ["url", "downloadUrl", "fileUrl", "location", "uri", "playbackUrl"])
        const kind = firstString(rec, ["kind", "type", "mediaType"]) || "audio"
        const duration = firstNumber(rec, ["durationSec", "duration", "durationSeconds"])
        return (
          <div key={url || index} className="rounded-xl ring-1 ring-border p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium"><Headphones className="size-4 text-primary" /> {t("calls.recordings.label")} {index + 1}</div>
              <div className="flex items-center gap-2">
                <Badge variant="outline">{kind}</Badge>
                {duration !== null && <span className="text-xs text-muted-foreground tabular-nums">{fmtDuration(duration)}</span>}
              </div>
            </div>
            {url ? (
              <>
                <audio controls preload="none" src={url} className="w-full" />
                <a href={url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline break-all">{url}</a>
              </>
            ) : (
              <pre className="text-[11px] text-muted-foreground overflow-auto">{JSON.stringify(rec, null, 2)}</pre>
            )}
          </div>
        )
      })}
    </div>
  )
}
