"use client"

import { useState } from "react"
import { Plus } from "lucide-react"
import { toast } from "sonner"
import { useI18n } from "@/lib/i18n"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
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

export function CreateOutboundDialog({ onCreated }: { onCreated: () => void }) {
  const { t } = useI18n()
  const { open, setOpen, busy, setBusy } = useSubmit()
  const [name, setName] = useState("")
  const [address, setAddress] = useState("")
  const [transport, setTransport] = useState("auto")
  const [numbers, setNumbers] = useState("")
  const [destinationCountry, setDestinationCountry] = useState("")
  const [authUsername, setAuthUsername] = useState("")
  const [authPassword, setAuthPassword] = useState("")
  const [metadata, setMetadata] = useState("")

  async function submit() {
    if (!name.trim()) return toast.error(t("trunks.form.nameRequired"))
    if (!address.trim()) return toast.error(t("trunks.form.addressRequired"))
    setBusy(true)
    try {
      const res = await fetch("/api/trunks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "outbound",
          name: name.trim(),
          address: address.trim(),
          transport,
          numbers: numbers.split(",").map((n) => n.trim()).filter(Boolean),
          destinationCountry: destinationCountry.trim(),
          authUsername: authUsername.trim(),
          authPassword: authPassword.trim(),
          metadata: metadata.trim(),
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || `HTTP ${res.status}`)
      }
      toast.success(t("trunks.outbound.created"))
      setOpen(false)
      setName(""); setAddress(""); setTransport("auto"); setNumbers(""); setDestinationCountry(""); setAuthUsername(""); setAuthPassword(""); setMetadata("")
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
        <Button size="sm"><Plus className="size-4" /> {t("trunks.outbound.new")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("trunks.outbound.new")}</DialogTitle>
          <DialogDescription>{t("trunks.outbound.dialog.description")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label={t("trunks.field.name")}><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("trunks.outbound.namePlaceholder")} /></Field>
          <Field label={t("trunks.outbound.addressLabel")}><Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t("trunks.outbound.addressPlaceholder")} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("trunks.field.transport")}>
              <Select value={transport} onValueChange={setTransport}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">{t("trunks.transport.auto")}</SelectItem>
                  <SelectItem value="udp">{t("trunks.transport.udp")}</SelectItem>
                  <SelectItem value="tcp">{t("trunks.transport.tcp")}</SelectItem>
                  <SelectItem value="tls">{t("trunks.transport.tls")}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("trunks.outbound.destinationCountry")}><Input value={destinationCountry} onChange={(e) => setDestinationCountry(e.target.value)} placeholder={t("trunks.outbound.countryPlaceholder")} /></Field>
          </div>
          <Field label={t("trunks.outbound.numbersLabel")}><Input value={numbers} onChange={(e) => setNumbers(e.target.value)} placeholder="+14155550100" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("trunks.field.authUsername")}><Input value={authUsername} onChange={(e) => setAuthUsername(e.target.value)} /></Field>
            <Field label={t("trunks.field.authPassword")}><Input type="password" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} /></Field>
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
