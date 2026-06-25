"use client"

import { useEffect, useState, useCallback } from "react"
import { Plus, Trash2, RefreshCw, PhoneIncoming, PhoneOutgoing, Route, Copy, Phone } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { EmptyState } from "@/components/ui/empty-state"
import { TableSkeletonRows } from "@/components/ui/table-skeleton"
import { toast } from "sonner"
import { useI18n } from "@/lib/i18n"

interface InboundTrunk {
  id: string
  name: string
  numbers: string[]
  allowedNumbers: string[]
  authUsername: string
  krispEnabled: boolean
  createdAt: string | null
}

interface OutboundTrunk {
  id: string
  name: string
  address: string
  transport: string
  destinationCountry: string
  numbers: string[]
  authUsername: string
  createdAt: string | null
}

interface DispatchRule {
  id: string
  name: string
  type: string
  roomName: string
  roomPrefix: string
  pin: string
  trunkIds: string[]
  createdAt: string | null
}

function copyId(id: string, success: string, failed: string) {
  navigator.clipboard.writeText(id).then(
    () => toast.success(success),
    () => toast.error(failed),
  )
}

function fmtDate(iso: string | null) {
  if (!iso) return "—"
  return new Date(iso).toLocaleString()
}

// Pretty-print E.164-ish phone numbers; falls back to the raw string for
// anything that isn't a clean +<digits> number (e.g. SIP URIs, wildcards).
function formatPhone(raw: string): string {
  const v = raw.trim()
  const m = v.match(/^\+(\d{1,3})(\d{6,12})$/)
  if (!m) return v
  const [, cc, rest] = m
  // US/Canada: +1 (415) 555-0100
  if (cc === "1" && rest.length === 10) {
    return `+1 (${rest.slice(0, 3)}) ${rest.slice(3, 6)}-${rest.slice(6)}`
  }
  // Generic: group the subscriber number in blocks of 3 from the right.
  const groups: string[] = []
  let s = rest
  while (s.length > 3) {
    groups.unshift(s.slice(-3))
    s = s.slice(0, -3)
  }
  groups.unshift(s)
  return `+${cc} ${groups.join(" ")}`
}

const MAX_VISIBLE_NUMBERS = 3

function NumberChips({ numbers, copiedLabel, failedLabel, clickToCopyLabel }: { numbers: string[]; copiedLabel: string; failedLabel: string; clickToCopyLabel: string }) {
  if (!numbers.length) {
    return <span className="text-sm text-muted-foreground">—</span>
  }

  const visible = numbers.slice(0, MAX_VISIBLE_NUMBERS)
  const overflow = numbers.slice(MAX_VISIBLE_NUMBERS)

  const copy = (n: string) =>
    navigator.clipboard.writeText(n).then(
      () => toast.success(copiedLabel),
      () => toast.error(failedLabel),
    )

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {visible.map((n) => (
        <Tooltip key={n}>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => copy(n)}
              className="group inline-flex items-center gap-1.5 rounded-full bg-muted/60 ring-1 ring-border px-2 py-0.5 text-xs font-medium tabular-nums hover:bg-muted hover:ring-primary/40 transition-colors"
            >
              <Phone className="size-3 text-muted-foreground group-hover:text-primary transition-colors" />
              {formatPhone(n)}
            </button>
          </TooltipTrigger>
          <TooltipContent className="font-mono text-xs">{n} · {clickToCopyLabel}</TooltipContent>
        </Tooltip>
      ))}
      {overflow.length > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge variant="outline" className="cursor-default rounded-full text-xs">
              +{overflow.length}
            </Badge>
          </TooltipTrigger>
          <TooltipContent className="font-mono text-xs">
            <div className="flex flex-col gap-0.5">
              {overflow.map((n) => (
                <span key={n}>{n}</span>
              ))}
            </div>
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  )
}

export function TrunksView() {
  const { t } = useI18n()
  const [inbound, setInbound] = useState<InboundTrunk[]>([])
  const [outbound, setOutbound] = useState<OutboundTrunk[]>([])
  const [rules, setRules] = useState<DispatchRule[]>([])
  const [loading, setLoading] = useState(true)

  const fetchAll = useCallback(async () => {
    try {
      const [trunksRes, rulesRes] = await Promise.all([
        fetch("/api/trunks"),
        fetch("/api/dispatch-rules"),
      ])
      if (trunksRes.ok) {
        const data = await trunksRes.json()
        setInbound(data.inbound || [])
        setOutbound(data.outbound || [])
      } else {
        const e = await trunksRes.json().catch(() => ({}))
        if (e.error) toast.error(e.error)
      }
      if (rulesRes.ok) {
        const data = await rulesRes.json()
        setRules(data.rules || [])
      }
    } catch (err) {
      console.error("Failed to fetch SIP config:", err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAll()
  }, [fetchAll])

  async function deleteTrunk(id: string, name: string) {
    if (!confirm(`${t("trunks.confirm.deleteTrunkPrefix")}${name}${t("trunks.confirm.deleteTrunkSuffix")}`)) return
    try {
      const res = await fetch(`/api/trunks?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || `HTTP ${res.status}`)
      }
      toast.success(`${t("trunks.toast.deleteTrunkPrefix")}${name}`)
      await fetchAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("trunks.toast.deleteTrunkFailed"))
    }
  }

  async function deleteRule(id: string, name: string) {
    if (!confirm(`${t("trunks.confirm.deleteRulePrefix")}${name || id}${t("trunks.confirm.deleteRuleSuffix")}`)) return
    try {
      const res = await fetch(`/api/dispatch-rules?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || `HTTP ${res.status}`)
      }
      toast.success(t("trunks.toast.deleteRule"))
      await fetchAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("trunks.toast.deleteRuleFailed"))
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight">{t("trunks.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("trunks.subtitle")}
          </p>
        </div>
        <Button onClick={fetchAll} variant="outline" size="sm">
          <RefreshCw className="size-4" /> {t("common.refresh")}
        </Button>
      </div>

      <Tabs defaultValue="inbound" className="space-y-4">
        <TabsList>
          <TabsTrigger value="inbound">
            <PhoneIncoming className="size-4" /> {t("trunks.tab.inbound")} ({inbound.length})
          </TabsTrigger>
          <TabsTrigger value="outbound">
            <PhoneOutgoing className="size-4" /> {t("trunks.tab.outbound")} ({outbound.length})
          </TabsTrigger>
          <TabsTrigger value="rules">
            <Route className="size-4" /> {t("trunks.tab.rules")} ({rules.length})
          </TabsTrigger>
        </TabsList>

        {/* Inbound */}
        <TabsContent value="inbound" className="space-y-3">
          <div className="flex justify-end">
            <CreateInboundDialog onCreated={fetchAll} />
          </div>
          <div className="rounded-2xl bg-card ring-1 ring-border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent border-border">
                  <TableHead>{t("trunks.field.name")}</TableHead>
                  <TableHead>{t("trunks.field.numbers")}</TableHead>
                  <TableHead>{t("trunks.field.authUser")}</TableHead>
                  <TableHead>{t("trunks.inbound.krisp")}</TableHead>
                  <TableHead>{t("common.created")}</TableHead>
                  <TableHead className="w-20" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableSkeletonRows rows={3} cols={6} />
                ) : inbound.length === 0 ? (
                  <TableRow className="hover:bg-transparent"><TableCell colSpan={6} className="p-0"><EmptyState icon={PhoneIncoming} title={t("trunks.inbound.empty.title")} description={t("trunks.inbound.empty.description")} /></TableCell></TableRow>
                ) : (
                  inbound.map((trunk) => (
                    <TableRow key={trunk.id} className="border-border">
                      <TableCell>
                        <div className="text-sm font-medium">{trunk.name || "—"}</div>
                        <button onClick={() => copyId(trunk.id, t("trunks.copy.idCopied"), t("trunks.copy.failed"))} className="text-[11px] text-muted-foreground font-mono hover:text-foreground inline-flex items-center gap-1">
                          {trunk.id} <Copy className="size-3" />
                        </button>
                      </TableCell>
                      <TableCell><NumberChips numbers={trunk.numbers} copiedLabel={t("trunks.copy.numberCopied")} failedLabel={t("trunks.copy.failed")} clickToCopyLabel={t("trunks.chips.clickToCopy")} /></TableCell>
                      <TableCell className="text-sm">{trunk.authUsername || "—"}</TableCell>
                      <TableCell className="text-sm">{trunk.krispEnabled ? t("trunks.inbound.krispOn") : t("trunks.inbound.krispOff")}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{fmtDate(trunk.createdAt)}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" className="size-8 text-destructive" onClick={() => deleteTrunk(trunk.id, trunk.name)}>
                          <Trash2 className="size-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Outbound */}
        <TabsContent value="outbound" className="space-y-3">
          <div className="flex justify-end">
            <CreateOutboundDialog onCreated={fetchAll} />
          </div>
          <div className="rounded-2xl bg-card ring-1 ring-border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent border-border">
                  <TableHead>{t("trunks.field.name")}</TableHead>
                  <TableHead>{t("trunks.field.address")}</TableHead>
                  <TableHead>{t("trunks.field.transport")}</TableHead>
                  <TableHead>{t("trunks.field.numbers")}</TableHead>
                  <TableHead>{t("common.created")}</TableHead>
                  <TableHead className="w-20" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableSkeletonRows rows={3} cols={6} />
                ) : outbound.length === 0 ? (
                  <TableRow className="hover:bg-transparent"><TableCell colSpan={6} className="p-0"><EmptyState icon={PhoneOutgoing} title={t("trunks.outbound.empty.title")} description={t("trunks.outbound.empty.description")} /></TableCell></TableRow>
                ) : (
                  outbound.map((trunk) => (
                    <TableRow key={trunk.id} className="border-border">
                      <TableCell>
                        <div className="text-sm font-medium">{trunk.name || "—"}</div>
                        <button onClick={() => copyId(trunk.id, t("trunks.copy.idCopied"), t("trunks.copy.failed"))} className="text-[11px] text-muted-foreground font-mono hover:text-foreground inline-flex items-center gap-1">
                          {trunk.id} <Copy className="size-3" />
                        </button>
                      </TableCell>
                      <TableCell className="text-sm font-mono">{trunk.address}</TableCell>
                      <TableCell className="text-sm uppercase">{trunk.transport}</TableCell>
                      <TableCell><NumberChips numbers={trunk.numbers} copiedLabel={t("trunks.copy.numberCopied")} failedLabel={t("trunks.copy.failed")} clickToCopyLabel={t("trunks.chips.clickToCopy")} /></TableCell>
                      <TableCell className="text-xs text-muted-foreground">{fmtDate(trunk.createdAt)}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" className="size-8 text-destructive" onClick={() => deleteTrunk(trunk.id, trunk.name)}>
                          <Trash2 className="size-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Dispatch rules */}
        <TabsContent value="rules" className="space-y-3">
          <div className="flex justify-end">
            <CreateRuleDialog inbound={inbound} onCreated={fetchAll} />
          </div>
          <div className="rounded-2xl bg-card ring-1 ring-border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent border-border">
                  <TableHead>{t("trunks.field.name")}</TableHead>
                  <TableHead>{t("trunks.field.type")}</TableHead>
                  <TableHead>{t("trunks.field.target")}</TableHead>
                  <TableHead>{t("trunks.field.trunks")}</TableHead>
                  <TableHead>{t("common.created")}</TableHead>
                  <TableHead className="w-20" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableSkeletonRows rows={3} cols={6} />
                ) : rules.length === 0 ? (
                  <TableRow className="hover:bg-transparent"><TableCell colSpan={6} className="p-0"><EmptyState icon={Route} title={t("trunks.dispatch.empty.title")} description={t("trunks.dispatch.empty.description")} /></TableCell></TableRow>
                ) : (
                  rules.map((r) => (
                    <TableRow key={r.id} className="border-border">
                      <TableCell>
                        <div className="text-sm font-medium">{r.name || "—"}</div>
                        <button onClick={() => copyId(r.id, t("trunks.copy.idCopied"), t("trunks.copy.failed"))} className="text-[11px] text-muted-foreground font-mono hover:text-foreground inline-flex items-center gap-1">
                          {r.id} <Copy className="size-3" />
                        </button>
                      </TableCell>
                      <TableCell className="text-sm capitalize">{r.type}</TableCell>
                      <TableCell className="text-sm font-mono">
                        {r.type === "direct" ? r.roomName : r.type === "individual" ? `${r.roomPrefix}*` : "—"}
                        {r.pin ? <span className="text-muted-foreground"> · {t("trunks.dispatch.targetPin")}</span> : null}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {r.trunkIds.length ? `${r.trunkIds.length}${t("trunks.dispatch.trunkCountSuffix")}` : t("trunks.dispatch.trunkAll")}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{fmtDate(r.createdAt)}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" className="size-8 text-destructive" onClick={() => deleteRule(r.id, r.name)}>
                          <Trash2 className="size-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}

function useSubmit() {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  return { open, setOpen, busy, setBusy }
}

function CreateInboundDialog({ onCreated }: { onCreated: () => void }) {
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

function CreateOutboundDialog({ onCreated }: { onCreated: () => void }) {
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
                  <SelectItem value="udp">UDP</SelectItem>
                  <SelectItem value="tcp">TCP</SelectItem>
                  <SelectItem value="tls">TLS</SelectItem>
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

function CreateRuleDialog({ inbound, onCreated }: { inbound: InboundTrunk[]; onCreated: () => void }) {
  const { t } = useI18n()
  const { open, setOpen, busy, setBusy } = useSubmit()
  const [name, setName] = useState("")
  const [type, setType] = useState("direct")
  const [roomName, setRoomName] = useState("")
  const [roomPrefix, setRoomPrefix] = useState("call-")
  const [pin, setPin] = useState("")
  const [trunkId, setTrunkId] = useState("all")
  const [hidePhoneNumber, setHidePhoneNumber] = useState(false)

  async function submit() {
    if (type === "direct" && !roomName.trim()) return toast.error(t("trunks.dispatch.roomNameRequired"))
    if (type === "individual" && !roomPrefix.trim()) return toast.error(t("trunks.dispatch.roomPrefixRequired"))
    setBusy(true)
    try {
      const res = await fetch("/api/dispatch-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          type,
          roomName: roomName.trim(),
          roomPrefix: roomPrefix.trim(),
          pin: pin.trim(),
          trunkIds: trunkId === "all" ? [] : [trunkId],
          hidePhoneNumber,
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || `HTTP ${res.status}`)
      }
      toast.success(t("trunks.dispatch.created"))
      setOpen(false)
      setName(""); setRoomName(""); setRoomPrefix("call-"); setPin(""); setTrunkId("all"); setHidePhoneNumber(false)
      onCreated()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("trunks.form.createRuleFailed"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Plus className="size-4" /> {t("trunks.dispatch.new")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("trunks.dispatch.new")}</DialogTitle>
          <DialogDescription>{t("trunks.dispatch.dialog.description")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label={t("trunks.field.name")}><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("trunks.dispatch.namePlaceholder")} /></Field>
          <Field label={t("trunks.field.type")}>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="direct">{t("trunks.dispatch.typeDirect")}</SelectItem>
                <SelectItem value="individual">{t("trunks.dispatch.typeIndividual")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {type === "direct" ? (
            <Field label={t("trunks.dispatch.roomName")}><Input value={roomName} onChange={(e) => setRoomName(e.target.value)} placeholder={t("trunks.dispatch.roomNamePlaceholder")} /></Field>
          ) : (
            <Field label={t("trunks.dispatch.roomPrefix")}><Input value={roomPrefix} onChange={(e) => setRoomPrefix(e.target.value)} placeholder={t("trunks.dispatch.roomPrefixPlaceholder")} /></Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("trunks.dispatch.pin")}><Input value={pin} onChange={(e) => setPin(e.target.value)} placeholder={t("trunks.dispatch.pinPlaceholder")} /></Field>
            <Field label={t("trunks.dispatch.trunk")}>
              <Select value={trunkId} onValueChange={setTrunkId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("trunks.dispatch.allTrunks")}</SelectItem>
                  {inbound.map((trunk) => (
                    <SelectItem key={trunk.id} value={trunk.id}>{trunk.name || trunk.id}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={hidePhoneNumber} onCheckedChange={setHidePhoneNumber} id="hide" />
            <Label htmlFor="hide">{t("trunks.dispatch.hidePhone")}</Label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>{t("common.cancel")}</Button>
          <Button onClick={submit} disabled={busy}>{busy ? t("trunks.form.creating") : t("trunks.form.create")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">{label}</Label>
      {children}
    </div>
  )
}
