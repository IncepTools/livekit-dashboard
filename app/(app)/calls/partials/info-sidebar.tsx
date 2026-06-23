"use client"

import { Headphones, Phone, UserRound } from "lucide-react"
import { type CallRow, customerPhone, vendorFor } from "@/lib/call-format"
import { useI18n } from "@/lib/i18n"
import { InfoCard } from "./detail-pieces"

export function InfoSidebar({ call }: { call: CallRow }) {
  const { t } = useI18n()
  const customer: Array<[string, string]> = [
    [t("calls.info.name"), call.customerName || "-"],
    [t("calls.info.phone"), call.customerPhone || customerPhone(call) || "-"],
    [t("calls.info.email"), call.customerEmail || "-"],
    [t("calls.info.company"), call.customerCompany || "-"],
    [t("calls.info.customerId"), call.customerId || "-"],
  ]
  const routing: Array<[string, string]> = [
    [t("calls.info.agent"), call.agentName || call.participantIdentity || "-"],
    [t("calls.info.queue"), call.queueName || "-"],
    [t("calls.info.campaign"), call.campaignName || "-"],
    [t("calls.info.language"), call.language || "-"],
    [t("calls.info.intent"), call.intent || "-"],
  ]
  const telephony: Array<[string, string]> = [
    [t("calls.info.telephonyVendor"), vendorFor(call, "telephony")],
    [t("calls.info.room"), call.room || "-"],
    [t("calls.info.sipCallId"), call.sipCallId || "-"],
    [t("calls.info.trunk"), call.trunkId || "-"],
    [t("common.region"), call.region || "-"],
  ]
  return (
    <div className="space-y-4">
      <InfoCard icon={UserRound} title={t("calls.info.customer")} rows={customer} />
      <InfoCard icon={Headphones} title={t("calls.info.routing")} rows={routing} />
      <InfoCard icon={Phone} title={t("calls.info.telephony")} rows={telephony} mono />
    </div>
  )
}
