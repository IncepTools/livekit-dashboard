"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Search, Filter, UserCog, Plus, Copy, Bot, KeyRound } from "lucide-react"
import { EmptyState } from "@/components/ui/empty-state"
import { TableSkeletonRows } from "@/components/ui/table-skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { StatusBadge } from "@/components/shared/status-badge"
import { useI18n } from "@/lib/i18n"
import { toast } from "sonner"

interface AgentRow {
  uuid: string
  email: string | null
  name: string | null
  image: string | null
  provider: string
  status: "pending" | "approved" | "suspended" | "unmapped"
  role: "agent" | "admin"
  kind: "human" | "service"
  liveKitIdentity: string
  apiKeyId: string | null
  lastLoginAt: string | null
  createdAt: string | null
  callCount: number
}

interface NewCredentials {
  agent: AgentRow
  apiKey: { keyId: string; secret: string }
}

const STATUS_VARIANT: Record<AgentRow["status"], "live" | "ending" | "down" | "neutral"> = {
  approved: "live",
  pending: "ending",
  suspended: "down",
  unmapped: "neutral",
}

const STATUS_OPTIONS = ["all", "approved", "pending", "suspended", "unmapped"] as const

function formatDate(iso: string | null): string {
  if (!iso) return "—"
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString()
}

function CopyField({ label, value }: { label: string; value: string }) {
  const copy = () => {
    navigator.clipboard?.writeText(value)
    toast.success(`${label} copied`)
  }
  return (
    <div className="space-y-1">
      <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="flex items-center gap-2 rounded-lg bg-muted/50 ring-1 ring-border px-2 py-1.5">
        <code className="flex-1 text-xs break-all">{value}</code>
        <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" onClick={copy}>
          <Copy className="size-3.5" />
        </Button>
      </div>
    </div>
  )
}

export function AgentsView() {
  const { t } = useI18n()
  const [agents, setAgents] = useState<AgentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")

  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState("")
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<NewCredentials | null>(null)

  const fetchAgents = useCallback(async () => {
    try {
      const res = await fetch("/api/agents")
      if (res.ok) {
        const data = await res.json()
        setAgents(data.agents || [])
      }
    } catch (err) {
      console.error("Failed to fetch agents:", err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAgents()
  }, [fetchAgents])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return agents.filter((a) => {
      const matchQuery =
        !q ||
        (a.name?.toLowerCase().includes(q) ?? false) ||
        (a.email?.toLowerCase().includes(q) ?? false) ||
        (a.apiKeyId?.toLowerCase().includes(q) ?? false) ||
        a.liveKitIdentity.toLowerCase().includes(q)
      const matchStatus = statusFilter === "all" || a.status === statusFilter
      return matchQuery && matchStatus
    })
  }, [agents, query, statusFilter])

  const submitCreate = useCallback(async () => {
    const name = newName.trim()
    if (!name) return
    setCreating(true)
    try {
      const res = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      setCreated(data as NewCredentials)
      setNewName("")
      await fetchAgents()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("agents.create.failed"))
    } finally {
      setCreating(false)
    }
  }, [newName, fetchAgents, t])

  const closeCreate = useCallback(() => {
    setCreateOpen(false)
    setCreated(null)
    setNewName("")
  }, [])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight">{t("agents.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t("agents.subtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={fetchAgents} variant="outline" size="sm">
            {t("common.refresh")}
          </Button>
          <Button onClick={() => setCreateOpen(true)} size="sm">
            <Plus className="size-4" /> {t("agents.create.button")}
          </Button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="rounded-2xl bg-card ring-1 ring-border p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="size-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("agents.search.placeholder")} className="ps-9" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44">
            <Filter className="size-4 me-1" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((opt) => (
              <SelectItem key={opt} value={opt}>
                {t(`agents.status.${opt}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="ms-auto text-xs text-muted-foreground">
          {filtered.length} / {agents.length}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-card ring-1 ring-border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent border-border">
              <TableHead>{t("agents.table.agent")}</TableHead>
              <TableHead>{t("agents.table.type")}</TableHead>
              <TableHead>{t("agents.table.emailOrKey")}</TableHead>
              <TableHead>{t("common.status")}</TableHead>
              <TableHead className="text-end">{t("agents.table.calls")}</TableHead>
              <TableHead>{t("agents.table.lastLogin")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableSkeletonRows rows={6} cols={6} />
            ) : filtered.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={6} className="p-0">
                  <EmptyState icon={UserCog} title={t("agents.empty.title")} description={t("agents.empty.description")} />
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((a) => (
                <TableRow key={a.uuid} className="border-border">
                  <TableCell>
                    <div className="font-medium">{a.name || t("agents.unnamed")}</div>
                    <div className="text-[11px] text-muted-foreground font-mono">{a.liveKitIdentity}</div>
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      {a.kind === "service" ? <Bot className="size-3.5" /> : <UserCog className="size-3.5" />}
                      {t(`agents.kind.${a.kind}`)}
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground font-mono text-xs">
                    {a.kind === "service" ? (a.apiKeyId || "—") : (a.email || "—")}
                  </TableCell>
                  <TableCell>
                    <StatusBadge variant={STATUS_VARIANT[a.status]}>{t(`agents.status.${a.status}`)}</StatusBadge>
                  </TableCell>
                  <TableCell className="text-end tabular-nums">{a.callCount}</TableCell>
                  <TableCell className="text-muted-foreground text-xs">{formatDate(a.lastLoginAt)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Create / credentials dialog */}
      <Dialog open={createOpen} onOpenChange={(open) => (open ? setCreateOpen(true) : closeCreate())}>
        <DialogContent>
          {!created ? (
            <>
              <DialogHeader>
                <DialogTitle>{t("agents.create.title")}</DialogTitle>
                <DialogDescription>{t("agents.create.description")}</DialogDescription>
              </DialogHeader>
              <div className="space-y-2 py-2">
                <Label htmlFor="agent-name">{t("agents.create.nameLabel")}</Label>
                <Input
                  id="agent-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={t("agents.create.namePlaceholder")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submitCreate()
                  }}
                  autoFocus
                />
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={closeCreate}>
                  {t("common.cancel")}
                </Button>
                <Button onClick={submitCreate} disabled={creating || !newName.trim()}>
                  {creating ? t("agents.create.creating") : t("agents.create.submit")}
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <KeyRound className="size-4 text-primary" /> {t("agents.created.title")}
                </DialogTitle>
                <DialogDescription className="text-warning">{t("agents.created.warning")}</DialogDescription>
              </DialogHeader>
              <div className="space-y-3 py-2">
                <CopyField label={t("agents.created.keyId")} value={created.apiKey.keyId} />
                <CopyField label={t("agents.created.secret")} value={created.apiKey.secret} />
                <CopyField label={t("agents.created.bearer")} value={`${created.apiKey.keyId}:${created.apiKey.secret}`} />
                <CopyField label={t("agents.created.identity")} value={created.agent.liveKitIdentity} />
                <p className="text-xs text-muted-foreground">{t("agents.created.identityHint")}</p>
              </div>
              <DialogFooter>
                <Button onClick={closeCreate}>{t("common.done")}</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
