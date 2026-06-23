"use client"

import { useState } from "react"
import { Plus } from "lucide-react"
import { toast } from "sonner"
import { useI18n } from "@/lib/i18n"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { useSubmit } from "../trunks.hooks"
import { Field } from "./field"

export function CreateInboundDialog({ onCreated }: { onCreated: () => void }) {
  const { t } = useI18n()
  const { open, setOpen, busy, setBusy } = useSubmit()
  const [name, setName] = useState("")
  const [numbers, setNumbers] = useState("")
  const [authUsername, setAuthUsername] = useState("")
  const [authPassword, setAuthPassword] = useState("")
  const [krispEnabled, setKrispEnabled] = useState(false)
  const [metadata, setMetadata] = useState("")

  async function submit() {
    if (!name.trim()) return toast.error(t("trunks.form.nameRequired"))
    setBusy(true)
    try {
      const res = await fetch("/api/trunks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "inbound",
          name: name.trim(),
          numbers: numbers.split(",").map((n) => n.trim()).filter(Boolean),
          authUsername: authUsername.trim(),
          authPassword: authPassword.trim(),
          krispEnabled,
          metadata: metadata.trim(),
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || `HTTP ${res.status}`)
      }
      toast.success(t("trunks.inbound.created"))
      setOpen(false)
      setName(""); setNumbers(""); setAuthUsername(""); setAuthPassword(""); setKrispEnabled(false); setMetadata("")
      onCreated()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("trunks.form.createTrunkFailed"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Plus className="size-4" /> {t("trunks.inbound.new")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("trunks.inbound.new")}</DialogTitle>
          <DialogDescription>{t("trunks.inbound.dialog.description")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label={t("trunks.field.name")}><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("trunks.inbound.namePlaceholder")} /></Field>
          <Field label={t("trunks.inbound.numbersLabel")}><Input value={numbers} onChange={(e) => setNumbers(e.target.value)} placeholder="+14155550100, +14155550101" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("trunks.field.authUsername")}><Input value={authUsername} onChange={(e) => setAuthUsername(e.target.value)} /></Field>
            <Field label={t("trunks.field.authPassword")}><Input type="password" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} /></Field>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={krispEnabled} onCheckedChange={setKrispEnabled} id="krisp" />
            <Label htmlFor="krisp">{t("trunks.inbound.krispLabel")}</Label>
          </div>
          <Field label={t("trunks.field.metadata")}><Textarea value={metadata} onChange={(e) => setMetadata(e.target.value)} rows={2} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>{t("common.cancel")}</Button>
          <Button onClick={submit} disabled={busy}>{busy ? t("trunks.form.creating") : t("trunks.form.create")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
