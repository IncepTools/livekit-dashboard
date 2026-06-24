"use client"

import { type CallRow, asRecord } from "@/lib/call-format"
import { useI18n } from "@/lib/i18n"
import { JsonBlock } from "./detail-pieces"

export function RawTab({ call }: { call: CallRow }) {
  const { t } = useI18n()
  const custom = asRecord(asRecord(call.crm).custom)
  return (
    <div className="space-y-3">
      {Object.keys(custom).length > 0 && <JsonBlock title={t("calls.raw.customFields")} value={custom} />}
      <JsonBlock title="Vendor data" value={call.vendorData} />
      <JsonBlock title={t("calls.raw.crm")} value={call.crm} />
      <JsonBlock title={t("calls.raw.metadata")} value={call.metadata} />
      <JsonBlock title={t("calls.raw.transcript")} value={call.transcript} />
    </div>
  )
}
