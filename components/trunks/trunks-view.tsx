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

function copyId(id: string) {
  navigator.clipboard.writeText(id).then(
    () => toast.success("ID copied"),
    () => toast.error("Failed to copy"),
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

function NumberChips({ numbers }: { numbers: string[] }) {
  if (!numbers.length) {
    return <span className="text-sm text-muted-foreground">—</span>
  }

  const visible = numbers.slice(0, MAX_VISIBLE_NUMBERS)
  const overflow = numbers.slice(MAX_VISIBLE_NUMBERS)

  const copy = (n: string) =>
    navigator.clipboard.writeText(n).then(
      () => toast.success("Number copied"),
      () => toast.error("Failed to copy"),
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
          <TooltipContent className="font-mono text-xs">{n} · click to copy</TooltipContent>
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
    if (!confirm(`Delete trunk "${name}"?`)) return
    try {
      const res = await fetch(`/api/trunks?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || `HTTP ${res.status}`)
      }
      toast.success(`Deleted trunk ${name}`)
      await fetchAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete trunk")
    }
  }

  async function deleteRule(id: string, name: string) {
    if (!confirm(`Delete dispatch rule "${name || id}"?`)) return
    try {
      const res = await fetch(`/api/dispatch-rules?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || `HTTP ${res.status}`)
      }
      toast.success("Deleted dispatch rule")
      await fetchAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete rule")
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight">SIP Trunks</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage inbound &amp; outbound SIP trunks and dispatch rules
          </p>
        </div>
        <Button onClick={fetchAll} variant="outline" size="sm">
          <RefreshCw className="size-4" /> Refresh
        </Button>
      </div>

      <Tabs defaultValue="inbound" className="space-y-4">
        <TabsList>
          <TabsTrigger value="inbound">
            <PhoneIncoming className="size-4" /> Inbound ({inbound.length})
          </TabsTrigger>
          <TabsTrigger value="outbound">
            <PhoneOutgoing className="size-4" /> Outbound ({outbound.length})
          </TabsTrigger>
          <TabsTrigger value="rules">
            <Route className="size-4" /> Dispatch rules ({rules.length})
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
                  <TableHead>Name</TableHead>
                  <TableHead>Numbers</TableHead>
                  <TableHead>Auth user</TableHead>
                  <TableHead>Krisp</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="w-20" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableSkeletonRows rows={3} cols={6} />
                ) : inbound.length === 0 ? (
                  <TableRow className="hover:bg-transparent"><TableCell colSpan={6} className="p-0"><EmptyState icon={PhoneIncoming} title="No inbound trunks" description="Create an inbound trunk to accept calls from your SIP provider into LiveKit rooms." /></TableCell></TableRow>
                ) : (
                  inbound.map((t) => (
                    <TableRow key={t.id} className="border-border">
                      <TableCell>
                        <div className="text-sm font-medium">{t.name || "—"}</div>
                        <button onClick={() => copyId(t.id)} className="text-[11px] text-muted-foreground font-mono hover:text-foreground inline-flex items-center gap-1">
                          {t.id} <Copy className="size-3" />
                        </button>
                      </TableCell>
                      <TableCell><NumberChips numbers={t.numbers} /></TableCell>
                      <TableCell className="text-sm">{t.authUsername || "—"}</TableCell>
                      <TableCell className="text-sm">{t.krispEnabled ? "on" : "off"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{fmtDate(t.createdAt)}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" className="size-8 text-destructive" onClick={() => deleteTrunk(t.id, t.name)}>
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
                  <TableHead>Name</TableHead>
                  <TableHead>Address</TableHead>
                  <TableHead>Transport</TableHead>
                  <TableHead>Numbers</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="w-20" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableSkeletonRows rows={3} cols={6} />
                ) : outbound.length === 0 ? (
                  <TableRow className="hover:bg-transparent"><TableCell colSpan={6} className="p-0"><EmptyState icon={PhoneOutgoing} title="No outbound trunks" description="Add an outbound trunk pointing at your carrier to place calls from the dashboard." /></TableCell></TableRow>
                ) : (
                  outbound.map((t) => (
                    <TableRow key={t.id} className="border-border">
                      <TableCell>
                        <div className="text-sm font-medium">{t.name || "—"}</div>
                        <button onClick={() => copyId(t.id)} className="text-[11px] text-muted-foreground font-mono hover:text-foreground inline-flex items-center gap-1">
                          {t.id} <Copy className="size-3" />
                        </button>
                      </TableCell>
                      <TableCell className="text-sm font-mono">{t.address}</TableCell>
                      <TableCell className="text-sm uppercase">{t.transport}</TableCell>
                      <TableCell><NumberChips numbers={t.numbers} /></TableCell>
                      <TableCell className="text-xs text-muted-foreground">{fmtDate(t.createdAt)}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" className="size-8 text-destructive" onClick={() => deleteTrunk(t.id, t.name)}>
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
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Trunks</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="w-20" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableSkeletonRows rows={3} cols={6} />
                ) : rules.length === 0 ? (
                  <TableRow className="hover:bg-transparent"><TableCell colSpan={6} className="p-0"><EmptyState icon={Route} title="No dispatch rules" description="Dispatch rules route inbound SIP calls into LiveKit rooms." /></TableCell></TableRow>
                ) : (
                  rules.map((r) => (
                    <TableRow key={r.id} className="border-border">
                      <TableCell>
                        <div className="text-sm font-medium">{r.name || "—"}</div>
                        <button onClick={() => copyId(r.id)} className="text-[11px] text-muted-foreground font-mono hover:text-foreground inline-flex items-center gap-1">
                          {r.id} <Copy className="size-3" />
                        </button>
                      </TableCell>
                      <TableCell className="text-sm capitalize">{r.type}</TableCell>
                      <TableCell className="text-sm font-mono">
                        {r.type === "direct" ? r.roomName : r.type === "individual" ? `${r.roomPrefix}*` : "—"}
                        {r.pin ? <span className="text-muted-foreground"> · PIN</span> : null}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {r.trunkIds.length ? `${r.trunkIds.length} trunk(s)` : "all"}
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
  const { open, setOpen, busy, setBusy } = useSubmit()
  const [name, setName] = useState("")
  const [numbers, setNumbers] = useState("")
  const [authUsername, setAuthUsername] = useState("")
  const [authPassword, setAuthPassword] = useState("")
  const [krispEnabled, setKrispEnabled] = useState(false)
  const [metadata, setMetadata] = useState("")

  async function submit() {
    if (!name.trim()) return toast.error("Name is required")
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
      toast.success("Inbound trunk created")
      setOpen(false)
      setName(""); setNumbers(""); setAuthUsername(""); setAuthPassword(""); setKrispEnabled(false); setMetadata("")
      onCreated()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create trunk")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Plus className="size-4" /> New inbound trunk</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New inbound trunk</DialogTitle>
          <DialogDescription>Accept calls from your SIP provider into LiveKit rooms.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="My provider trunk" /></Field>
          <Field label="Phone numbers (comma separated)"><Input value={numbers} onChange={(e) => setNumbers(e.target.value)} placeholder="+14155550100, +14155550101" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Auth username"><Input value={authUsername} onChange={(e) => setAuthUsername(e.target.value)} /></Field>
            <Field label="Auth password"><Input type="password" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} /></Field>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={krispEnabled} onCheckedChange={setKrispEnabled} id="krisp" />
            <Label htmlFor="krisp">Enable Krisp noise cancellation</Label>
          </div>
          <Field label="Metadata"><Textarea value={metadata} onChange={(e) => setMetadata(e.target.value)} rows={2} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? "Creating..." : "Create"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CreateOutboundDialog({ onCreated }: { onCreated: () => void }) {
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
    if (!name.trim()) return toast.error("Name is required")
    if (!address.trim()) return toast.error("Address is required")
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
      toast.success("Outbound trunk created")
      setOpen(false)
      setName(""); setAddress(""); setTransport("auto"); setNumbers(""); setDestinationCountry(""); setAuthUsername(""); setAuthPassword(""); setMetadata("")
      onCreated()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create trunk")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Plus className="size-4" /> New outbound trunk</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New outbound trunk</DialogTitle>
          <DialogDescription>Place outbound calls through your SIP provider.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="My provider trunk" /></Field>
          <Field label="SIP address (host:port)"><Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="sip.provider.com" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Transport">
              <Select value={transport} onValueChange={setTransport}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto</SelectItem>
                  <SelectItem value="udp">UDP</SelectItem>
                  <SelectItem value="tcp">TCP</SelectItem>
                  <SelectItem value="tls">TLS</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Destination country"><Input value={destinationCountry} onChange={(e) => setDestinationCountry(e.target.value)} placeholder="US" /></Field>
          </div>
          <Field label="Phone numbers (comma separated)"><Input value={numbers} onChange={(e) => setNumbers(e.target.value)} placeholder="+14155550100" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Auth username"><Input value={authUsername} onChange={(e) => setAuthUsername(e.target.value)} /></Field>
            <Field label="Auth password"><Input type="password" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} /></Field>
          </div>
          <Field label="Metadata"><Textarea value={metadata} onChange={(e) => setMetadata(e.target.value)} rows={2} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? "Creating..." : "Create"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CreateRuleDialog({ inbound, onCreated }: { inbound: InboundTrunk[]; onCreated: () => void }) {
  const { open, setOpen, busy, setBusy } = useSubmit()
  const [name, setName] = useState("")
  const [type, setType] = useState("direct")
  const [roomName, setRoomName] = useState("")
  const [roomPrefix, setRoomPrefix] = useState("call-")
  const [pin, setPin] = useState("")
  const [trunkId, setTrunkId] = useState("all")
  const [hidePhoneNumber, setHidePhoneNumber] = useState(false)

  async function submit() {
    if (type === "direct" && !roomName.trim()) return toast.error("Room name is required")
    if (type === "individual" && !roomPrefix.trim()) return toast.error("Room prefix is required")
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
      toast.success("Dispatch rule created")
      setOpen(false)
      setName(""); setRoomName(""); setRoomPrefix("call-"); setPin(""); setTrunkId("all"); setHidePhoneNumber(false)
      onCreated()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create rule")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Plus className="size-4" /> New dispatch rule</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New dispatch rule</DialogTitle>
          <DialogDescription>Route inbound SIP calls to LiveKit rooms.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" /></Field>
          <Field label="Type">
            <Select value={type} onValueChange={setType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="direct">Direct — all callers into one room</SelectItem>
                <SelectItem value="individual">Individual — a new room per caller</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {type === "direct" ? (
            <Field label="Room name"><Input value={roomName} onChange={(e) => setRoomName(e.target.value)} placeholder="support-line" /></Field>
          ) : (
            <Field label="Room prefix"><Input value={roomPrefix} onChange={(e) => setRoomPrefix(e.target.value)} placeholder="call-" /></Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="PIN (optional)"><Input value={pin} onChange={(e) => setPin(e.target.value)} placeholder="1234" /></Field>
            <Field label="Trunk">
              <Select value={trunkId} onValueChange={setTrunkId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All trunks</SelectItem>
                  {inbound.map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.name || t.id}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={hidePhoneNumber} onCheckedChange={setHidePhoneNumber} id="hide" />
            <Label htmlFor="hide">Hide caller phone number</Label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? "Creating..." : "Create"}</Button>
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
