"use client"

import { useEffect, useState } from "react"
import { Activity, FileText, Save, UserRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import {
  type CallRow,
  PRIORITY_OPTIONS,
  SENTIMENT_OPTIONS,
  STATUS_OPTIONS,
  splitList,
} from "@/lib/call-format"
import { useI18n } from "@/lib/i18n"
import { initForm } from "../calls.utils"
import { SectionTitle, FieldInput, FieldArea, FieldSelect } from "./detail-pieces"

export function CrmEditor({ call, onUpdated }: { call: CallRow; onUpdated: (call: CallRow) => void }) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState(() => initForm(call))

  useEffect(() => { setForm(initForm(call)) }, [call])

  const set = (key: keyof ReturnType<typeof initForm>) => (value: string) => setForm((f) => ({ ...f, [key]: value }))

  async function save() {
    setBusy(true)
    try {
      const res = await fetch(`/api/calls/${call.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: form.status,
          customerName: form.customerName,
          customerEmail: form.customerEmail,
          customerCompany: form.customerCompany,
          customerPhone: form.customerPhone,
          agentName: form.agentName,
          queueName: form.queueName,
          campaignName: form.campaignName,
          disposition: form.disposition,
          priority: form.priority,
          sentiment: form.sentiment,
          intent: form.intent,
          language: form.language,
          summary: form.summary,
          notes: form.notes,
          flags: splitList(form.flags),
          tags: splitList(form.tags),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      onUpdated(data.call as CallRow)
      toast.success(t("calls.toast.updated"))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("calls.error.save"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <SectionTitle icon={UserRound} title={t("calls.crm.customerRouting")} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FieldInput label={t("calls.crm.customerName")} value={form.customerName} onChange={set("customerName")} />
        <FieldInput label={t("calls.info.phone")} value={form.customerPhone} onChange={set("customerPhone")} />
        <FieldInput label={t("calls.info.email")} value={form.customerEmail} onChange={set("customerEmail")} />
        <FieldInput label={t("calls.info.company")} value={form.customerCompany} onChange={set("customerCompany")} />
        <FieldInput label={t("calls.info.agent")} value={form.agentName} onChange={set("agentName")} />
        <FieldInput label={t("calls.info.queue")} value={form.queueName} onChange={set("queueName")} />
        <FieldInput label={t("calls.info.campaign")} value={form.campaignName} onChange={set("campaignName")} />
        <FieldInput label={t("calls.info.language")} value={form.language} onChange={set("language")} />
      </div>

      <SectionTitle icon={Activity} title={t("calls.crm.classification")} />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <FieldSelect label={t("common.status")} value={form.status} onChange={set("status")} options={[...STATUS_OPTIONS]} />
        <FieldSelect label={t("calls.column.priority")} value={form.priority} onChange={set("priority")} options={[...PRIORITY_OPTIONS]} />
        <FieldSelect label={t("calls.column.sentiment")} value={form.sentiment} onChange={set("sentiment")} options={[...SENTIMENT_OPTIONS]} />
        <FieldInput label={t("calls.signal.disposition")} value={form.disposition} onChange={set("disposition")} placeholder="resolved" />
      </div>
      <FieldInput label={t("calls.signal.intent")} value={form.intent} onChange={set("intent")} placeholder="billing_dispute" />

      <SectionTitle icon={FileText} title={t("calls.section.notes")} />
      <FieldArea label={t("calls.section.summary")} value={form.summary} onChange={set("summary")} className="min-h-24" />
      <FieldArea label={t("calls.section.notes")} value={form.notes} onChange={set("notes")} className="min-h-28" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FieldInput label={t("calls.crm.flagsLabel")} value={form.flags} onChange={set("flags")} placeholder="escalation-risk, callback" />
        <FieldInput label={t("calls.crm.tagsLabel")} value={form.tags} onChange={set("tags")} placeholder="vip, renewal" />
      </div>

      <div className="flex justify-end">
        <Button onClick={save} disabled={busy}><Save className="size-4" /> {busy ? t("calls.crm.saving") : t("calls.crm.saveChanges")}</Button>
      </div>
    </div>
  )
}
