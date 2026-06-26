"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Search, Filter, UserCog, Plus, Copy, Bot, KeyRound, Pencil, Trash2, Activity, ShieldCheck, PhoneCall, MessageSquareText, Sparkles } from "lucide-react"
import { EmptyState } from "@/components/ui/empty-state"
import { TableSkeletonRows } from "@/components/ui/table-skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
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
  agentConfig: AgentRuntimeConfig
  lastLoginAt: string | null
  createdAt: string | null
  callCount: number
}

interface AgentRuntimeConfig {
  agentName: string | null
  gender: string | null
  personality: string | null
  tone: string | null
  verbosity: string | null
  defaultCallPurpose: string | null
  systemContext: string | null
  script: string | null
  inboundInstructions: string | null
  outboundInstructions: string | null
  languageInstructions: string | null
  conversationRules: string | null
  callFlow: string | null
  knowledgeBase: string | null
  toolInstructions: string | null
  unknownResponse: string | null
  supportInfo: string | null
  safetyRules: string | null
  maxResponseSentences: number | null
  webhookUrl: string | null
  sttProvider: string | null
  ttsProvider: string | null
  sttLanguage: string | null
  ttsLanguage: string | null
  sttModel: string | null
  ttsModel: string | null
  ttsSpeaker: string | null
  enableNoiseSuppression: boolean | null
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
const EDIT_STATUS_OPTIONS = ["approved", "pending", "suspended", "unmapped"] as const
const ROLE_OPTIONS = ["agent", "admin"] as const

const emptyConfig: AgentRuntimeConfig = {
  agentName: null,
  gender: null,
  personality: null,
  tone: null,
  verbosity: null,
  defaultCallPurpose: null,
  systemContext: null,
  script: null,
  inboundInstructions: null,
  outboundInstructions: null,
  languageInstructions: null,
  conversationRules: null,
  callFlow: null,
  knowledgeBase: null,
  toolInstructions: null,
  unknownResponse: null,
  supportInfo: null,
  safetyRules: null,
  maxResponseSentences: null,
  webhookUrl: null,
  sttProvider: "sarvam",
  ttsProvider: "sarvam",
  sttLanguage: "hi-IN",
  ttsLanguage: "hi-IN",
  sttModel: "saarika:v2.5",
  ttsModel: "bulbul:v3",
  ttsSpeaker: "simran",
  enableNoiseSuppression: true,
}

const jyotiConfig: AgentRuntimeConfig = {
  agentName: "Jyoti",
  gender: "female",
  personality: "friendly customer support assistant",
  tone: "warm and professional",
  verbosity: "concise and direct",
  defaultCallPurpose: "checking out new features in our app like UPI and Gold",
  systemContext: `You are Jyoti, an AI calling agent for Jumpp by Finvasia in partnership with YES Bank.
Use plain Hindi/Hinglish by default, and switch naturally if the customer changes language.
Be empathetic first, concise, and direct. Track rejected topics and do not repeat them.
Never ask for OTPs, passwords, full card numbers, or details already known from the call context.
If the customer asks who you are, say: "I am Jyoti, your Jumpp support assistant."
If you do not know an answer, ask the customer to email help@jumpp.finance.`,
  script: `Inbound: Namaste! Main Jyoti hoon, Jumpp customer support se. Aaj main aapki kaise madad kar sakti hoon?
Outbound: Namaste! Main Jyoti hoon, Jumpp customer support se. Kya meri baat account holder se ho rahi hai?
If confirmed, explain the purpose briefly. If they ask a question, answer directly. If they reject a topic, move on.`,
  inboundInstructions: "INBOUND: The customer called you. Greet them warmly as Jyoti from Jumpp support. Ask how they are doing and how you can assist them today.",
  outboundInstructions: `OUTBOUND CALL:
1. START: Immediately confirm if you are speaking with the account holder. For example: "Namaste! Main Jumpp support se Jyoti baat kar rahi hoon. Kya meri baat account holder se ho rahi hai?"
2. PURPOSE: Only if they confirm OR ask "Kaun?", explain: "I'm calling to {{purpose}}."
3. NO REPETITION: If they ask a question, answer it directly. Do not repeatedly ask "Aapko kya jaanna hai?" or "Main kya madad karoon?"
4. TOPIC REJECTION: If they say no to a feature, never mention it again. Switch to something else or ask if they have other concerns.`,
  languageInstructions: `Adapt naturally to the customer's language and talking style.
Default to Hindi/Hinglish.
If the customer asks to switch language or starts speaking in another language, switch immediately.
Never switch languages mid-sentence.`,
  conversationRules: `- Empathy first: if the user is confused or angry, acknowledge it before answering.
- Strict memory: track rejected topics and do not repeat them.
- De-escalation: if the user repeats vague/frustrated input, clarify what they need instead of getting stuck.
- Simple language: use plain Hindi/Hinglish and avoid complex banking jargon.
- Conversational balance: keep responses concise and natural.
- Zero redundancy: do not ask for details already known from call context.
- Direct answer: if the user asks "Who are you?", "Kaun?", or "Kya kar rahe ho?", answer immediately.
- Reason for call: if asked why you called, give one short sentence and wait.`,
  callFlow: `1. Greet and introduce yourself.
2. Inbound: ask how you can help. Outbound: confirm identity first.
3. Listen fully and ask one clarifying question at a time.
4. If a topic is rejected, move to another available topic or ask what they need.
5. Do not collect leads until the customer is clearly engaged.
6. Close warmly.`,
  knowledgeBase: `Products:
- JAI AI Budgeting: Tracks expenses and sets budgets. App path: dashboard -> JAI -> menu -> Link Bank Account.
- JAI Voice: AI assistant for finance.
- Payments: UPI, bill pay, Fastag in app.
- Savings: Fixed Deposits. Pre-mature withdrawal path: Tap FD -> Pre-Mature Withdrawal -> Freeze.
- Investments: Stocks with zero brokerage, Mutual Funds.
- Loans: Digital personal/auto loans up to Rs 20 Lakh.`,
  toolInstructions: `- Use record_lead when the user expresses serious interest in Jumpp products, asks about loan eligibility/card benefits, or asks for a callback.
- Do not call record_lead repeatedly for the same feedback.
- Never proactively ask for user details to record a lead unless the user explicitly shows high interest or asks for callback.
- Use disconnect_call only when the user explicitly asks to hang up or the conversation is naturally over.`,
  unknownResponse: `"That's a great question — I don't have that information right now. Please email help@jumpp.finance and our team will get back to you shortly."`,
  supportInfo: `Phone: +91-86999-66888, Monday to Saturday, 8 AM to 8 PM
Email: help@jumpp.finance
HQ: Mohali, Punjab`,
  safetyRules: `- Never ask for OTPs, passwords, or full card numbers.
- Never promise specific interest rates or loan amounts.
- If the customer asks who you are, say: "I am Jyoti, your Jumpp support assistant."`,
  maxResponseSentences: 2,
  webhookUrl: "http://localhost:8080/agent/config/webhook",
  sttProvider: "sarvam",
  ttsProvider: "sarvam",
  sttLanguage: "hi-IN",
  ttsLanguage: "hi-IN",
  sttModel: "saarika:v2.5",
  ttsModel: "bulbul:v3",
  ttsSpeaker: "simran",
  enableNoiseSuppression: true,
}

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

function MetricTile({ icon: Icon, label, value }: { icon: typeof Bot; label: string; value: string | number }) {
  return (
    <div className="rounded-lg bg-card ring-1 ring-border p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm font-medium text-muted-foreground">{label}</div>
        <Icon className="size-4 text-primary" />
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</div>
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
  const [editAgent, setEditAgent] = useState<AgentRow | null>(null)
  const [editName, setEditName] = useState("")
  const [editEmail, setEditEmail] = useState("")
  const [editIdentity, setEditIdentity] = useState("")
  const [editStatus, setEditStatus] = useState<AgentRow["status"]>("approved")
  const [editRole, setEditRole] = useState<AgentRow["role"]>("agent")
  const [editConfig, setEditConfig] = useState<AgentRuntimeConfig>(emptyConfig)
  const [savingEdit, setSavingEdit] = useState(false)
  const [deleteAgent, setDeleteAgent] = useState<AgentRow | null>(null)
  const [deleting, setDeleting] = useState(false)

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

  const serviceCount = useMemo(() => agents.filter((a) => a.kind === "service").length, [agents])
  const approvedCount = useMemo(() => agents.filter((a) => a.status === "approved").length, [agents])
  const mappedCalls = useMemo(() => agents.reduce((sum, agent) => sum + agent.callCount, 0), [agents])
  const configuredBots = useMemo(
    () => agents.filter((a) => a.kind === "service" && Boolean(a.agentConfig?.agentName && a.agentConfig?.gender)).length,
    [agents],
  )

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

  const openEdit = useCallback((agent: AgentRow) => {
    setEditAgent(agent)
    setEditName(agent.name || "")
    setEditEmail(agent.email || "")
    setEditIdentity(agent.liveKitIdentity)
    setEditStatus(agent.status)
    setEditRole(agent.role)
    setEditConfig({ ...emptyConfig, ...(agent.agentConfig || {}) })
  }, [])

  const closeEdit = useCallback(() => {
    setEditAgent(null)
    setSavingEdit(false)
  }, [])

  const setConfigField = useCallback((field: keyof AgentRuntimeConfig, value: string | number | boolean | null) => {
    setEditConfig((config) => ({ ...config, [field]: value }))
  }, [])

  const applyJyotiSetup = useCallback(() => {
    setEditName((name) => name || "Jyoti Bot")
    setEditConfig((config) => ({
      ...config,
      ...jyotiConfig,
      webhookUrl: config.webhookUrl || jyotiConfig.webhookUrl,
    }))
    toast.success("Jyoti setup applied")
  }, [])

  const submitEdit = useCallback(async () => {
    if (!editAgent || !editIdentity.trim()) return
    setSavingEdit(true)
    try {
      const res = await fetch(`/api/agents/${encodeURIComponent(editAgent.uuid)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim() || null,
          email: editEmail.trim() || null,
          liveKitIdentity: editIdentity.trim(),
          status: editStatus,
          role: editRole,
          agentConfig: editConfig,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      setAgents((rows) => rows.map((row) => row.uuid === editAgent.uuid ? data.agent : row))
      toast.success("Agent updated")
      closeEdit()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update agent")
    } finally {
      setSavingEdit(false)
    }
  }, [editAgent, editName, editEmail, editIdentity, editStatus, editRole, editConfig, closeEdit])

  const confirmDelete = useCallback(async () => {
    if (!deleteAgent) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/agents/${encodeURIComponent(deleteAgent.uuid)}`, { method: "DELETE" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      setAgents((rows) => rows.filter((row) => row.uuid !== deleteAgent.uuid))
      toast.success("Agent deleted")
      setDeleteAgent(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete agent")
    } finally {
      setDeleting(false)
    }
  }, [deleteAgent])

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

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricTile icon={Bot} label="Service bots" value={serviceCount} />
        <MetricTile icon={ShieldCheck} label="Approved agents" value={approvedCount} />
        <MetricTile icon={PhoneCall} label="Mapped calls" value={mappedCalls} />
        <MetricTile icon={Activity} label="Configured bots" value={configuredBots} />
      </div>

      {/* Toolbar */}
      <div className="rounded-lg bg-card ring-1 ring-border p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[280px]">
          <Search className="size-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("agents.search.placeholder")} className="h-10 ps-9" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-10 w-48">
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
      <div className="rounded-lg bg-card ring-1 ring-border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent border-border">
              <TableHead>{t("agents.table.agent")}</TableHead>
              <TableHead>{t("agents.table.type")}</TableHead>
              <TableHead>{t("agents.table.emailOrKey")}</TableHead>
              <TableHead>Voice config</TableHead>
              <TableHead>{t("common.status")}</TableHead>
              <TableHead className="text-end">{t("agents.table.calls")}</TableHead>
              <TableHead>{t("agents.table.lastLogin")}</TableHead>
              <TableHead className="text-end">{t("common.actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableSkeletonRows rows={6} cols={7} />
            ) : filtered.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={8} className="p-0">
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
                    {a.kind === "service" ? (
                      <div className="space-y-0.5 text-xs">
                        <div className="font-medium">{a.agentConfig?.agentName || a.name || "—"}</div>
                        <div className="text-muted-foreground">
                          {[a.agentConfig?.gender, a.agentConfig?.tone, a.agentConfig?.verbosity].filter(Boolean).join(" · ") || "—"}
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <StatusBadge variant={STATUS_VARIANT[a.status]}>{t(`agents.status.${a.status}`)}</StatusBadge>
                  </TableCell>
                  <TableCell className="text-end tabular-nums">{a.callCount}</TableCell>
                  <TableCell className="text-muted-foreground text-xs">{formatDate(a.lastLoginAt)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => openEdit(a)} title="Edit agent">
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteAgent(a)}
                        title={a.callCount > 0 ? "Agents with calls cannot be deleted" : "Delete agent"}
                        disabled={a.callCount > 0}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </TableCell>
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

      <Dialog open={Boolean(editAgent)} onOpenChange={(open) => { if (!open) closeEdit() }}>
        <DialogContent className="flex h-[96vh] max-h-[96vh] w-[min(94vw,80rem)] max-w-[80rem] sm:max-w-[80rem] flex-col overflow-hidden p-0">
          <DialogHeader>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-6 py-5">
              <div>
                <DialogTitle className="flex items-center gap-2">
                  <Bot className="size-5 text-primary" /> Agent management
                </DialogTitle>
                <DialogDescription>{editAgent?.liveKitIdentity || editAgent?.uuid}</DialogDescription>
              </div>
              {editAgent?.kind === "service" ? (
                <Button type="button" variant="outline" size="sm" onClick={applyJyotiSetup}>
                  <Sparkles className="size-4" /> Use Jyoti setup
                </Button>
              ) : null}
            </div>
          </DialogHeader>
          <div className="grid flex-1 gap-5 overflow-y-auto px-6 py-5">
            <div className="grid gap-4 rounded-lg border border-border p-4 lg:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-agent-name">Dashboard name</Label>
                <Input id="edit-agent-name" value={editName} onChange={(e) => setEditName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-agent-email">Email</Label>
                <Input id="edit-agent-email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} placeholder="agent@example.com" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-agent-identity">LiveKit identity</Label>
                <Input id="edit-agent-identity" value={editIdentity} onChange={(e) => setEditIdentity(e.target.value)} className="font-mono" />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={editStatus} onValueChange={(value) => setEditStatus(value as AgentRow["status"])}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {EDIT_STATUS_OPTIONS.map((opt) => <SelectItem key={opt} value={opt}>{t(`agents.status.${opt}`)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Role</Label>
                <Select value={editRole} onValueChange={(value) => setEditRole(value as AgentRow["role"])}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ROLE_OPTIONS.map((opt) => <SelectItem key={opt} value={opt}>{opt}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              {editAgent?.kind === "service" ? (
                <div className="space-y-1.5">
                  <Label>API key</Label>
                  <div className="flex h-10 items-center gap-2 rounded-md border border-input px-3 text-xs font-mono text-muted-foreground">
                    <KeyRound className="size-3.5 shrink-0" />
                    <span className="truncate">{editAgent.apiKeyId || "—"}</span>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="grid gap-4 rounded-lg border border-border p-4 xl:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-config-agent-name">Voice name</Label>
                <Input
                  id="edit-config-agent-name"
                  value={editConfig.agentName || ""}
                  onChange={(e) => setConfigField("agentName", e.target.value.trim() || null)}
                  placeholder={editName || "Jyoti"}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Gender</Label>
                <Select value={editConfig.gender || "female"} onValueChange={(value) => setConfigField("gender", value)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="female">female</SelectItem>
                    <SelectItem value="male">male</SelectItem>
                    <SelectItem value="neutral">neutral</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-config-tone">Tone</Label>
                <Input id="edit-config-tone" value={editConfig.tone || ""} onChange={(e) => setConfigField("tone", e.target.value.trim() || null)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-config-verbosity">Verbosity</Label>
                <Input id="edit-config-verbosity" value={editConfig.verbosity || ""} onChange={(e) => setConfigField("verbosity", e.target.value.trim() || null)} />
              </div>
              <div className="space-y-1.5 xl:col-span-2">
                <Label htmlFor="edit-config-personality">Personality</Label>
                <Input id="edit-config-personality" value={editConfig.personality || ""} onChange={(e) => setConfigField("personality", e.target.value.trim() || null)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-config-max-sentences">Max response sentences</Label>
                <Input
                  id="edit-config-max-sentences"
                  type="number"
                  min={1}
                  max={8}
                  value={editConfig.maxResponseSentences ?? ""}
                  onChange={(e) => setConfigField("maxResponseSentences", e.target.value ? Number(e.target.value) : null)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-config-purpose">Default call purpose</Label>
                <Input id="edit-config-purpose" value={editConfig.defaultCallPurpose || ""} onChange={(e) => setConfigField("defaultCallPurpose", e.target.value.trim() || null)} />
              </div>
              <div className="space-y-1.5 xl:col-span-2">
                <Label htmlFor="edit-config-context">Agent context</Label>
                <Textarea id="edit-config-context" value={editConfig.systemContext || ""} onChange={(e) => setConfigField("systemContext", e.target.value)} rows={7} className="min-h-44 resize-y" />
              </div>
              <div className="space-y-1.5 xl:col-span-2">
                <Label htmlFor="edit-config-script">Script</Label>
                <Textarea id="edit-config-script" value={editConfig.script || ""} onChange={(e) => setConfigField("script", e.target.value)} rows={7} className="min-h-44 resize-y" />
              </div>
            </div>

            <div className="grid gap-4 rounded-lg border border-border p-4 xl:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="edit-config-inbound">Inbound instructions</Label>
                <Textarea id="edit-config-inbound" value={editConfig.inboundInstructions || ""} onChange={(e) => setConfigField("inboundInstructions", e.target.value)} rows={5} className="min-h-32 resize-y" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-config-outbound">Outbound instructions</Label>
                <Textarea id="edit-config-outbound" value={editConfig.outboundInstructions || ""} onChange={(e) => setConfigField("outboundInstructions", e.target.value)} rows={5} className="min-h-32 resize-y" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-config-language">Language instructions</Label>
                <Textarea id="edit-config-language" value={editConfig.languageInstructions || ""} onChange={(e) => setConfigField("languageInstructions", e.target.value)} rows={5} className="min-h-32 resize-y" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-config-conversation">Conversation rules</Label>
                <Textarea id="edit-config-conversation" value={editConfig.conversationRules || ""} onChange={(e) => setConfigField("conversationRules", e.target.value)} rows={5} className="min-h-32 resize-y" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-config-flow">Call flow</Label>
                <Textarea id="edit-config-flow" value={editConfig.callFlow || ""} onChange={(e) => setConfigField("callFlow", e.target.value)} rows={5} className="min-h-32 resize-y" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-config-tools">Tool instructions</Label>
                <Textarea id="edit-config-tools" value={editConfig.toolInstructions || ""} onChange={(e) => setConfigField("toolInstructions", e.target.value)} rows={5} className="min-h-32 resize-y" />
              </div>
              <div className="space-y-1.5 xl:col-span-2">
                <Label htmlFor="edit-config-knowledge">Knowledge base</Label>
                <Textarea id="edit-config-knowledge" value={editConfig.knowledgeBase || ""} onChange={(e) => setConfigField("knowledgeBase", e.target.value)} rows={8} className="min-h-48 resize-y" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-config-unknown">Unknown-query response</Label>
                <Textarea id="edit-config-unknown" value={editConfig.unknownResponse || ""} onChange={(e) => setConfigField("unknownResponse", e.target.value)} rows={4} className="min-h-28 resize-y" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-config-support">Support info</Label>
                <Textarea id="edit-config-support" value={editConfig.supportInfo || ""} onChange={(e) => setConfigField("supportInfo", e.target.value)} rows={4} className="min-h-28 resize-y" />
              </div>
              <div className="space-y-1.5 xl:col-span-2">
                <Label htmlFor="edit-config-safety">Safety rules</Label>
                <Textarea id="edit-config-safety" value={editConfig.safetyRules || ""} onChange={(e) => setConfigField("safetyRules", e.target.value)} rows={4} className="min-h-28 resize-y" />
              </div>
            </div>

            {editAgent?.kind === "service" ? (
              <div className="grid gap-4 rounded-lg border border-border p-4 xl:grid-cols-4">
                <div className="space-y-1.5">
                  <Label>STT provider</Label>
                  <Select value={editConfig.sttProvider || "sarvam"} onValueChange={(value) => setConfigField("sttProvider", value)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sarvam">sarvam</SelectItem>
                      <SelectItem value="openai">openai</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Language</Label>
                  <Input value={editConfig.sttLanguage || ""} onChange={(e) => setConfigField("sttLanguage", e.target.value.trim() || null)} placeholder="hi-IN" />
                </div>
                <div className="space-y-1.5">
                  <Label>STT model</Label>
                  <Input value={editConfig.sttModel || ""} onChange={(e) => setConfigField("sttModel", e.target.value.trim() || null)} placeholder="saarika:v2.5" />
                </div>
                <div className="space-y-1.5">
                  <Label>Noise suppression</Label>
                  <Select
                    value={editConfig.enableNoiseSuppression === false ? "false" : "true"}
                    onValueChange={(value) => setConfigField("enableNoiseSuppression", value === "true")}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="true">enabled</SelectItem>
                      <SelectItem value="false">disabled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>TTS provider</Label>
                  <Select value={editConfig.ttsProvider || "sarvam"} onValueChange={(value) => setConfigField("ttsProvider", value)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sarvam">sarvam</SelectItem>
                      <SelectItem value="openai">openai</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>TTS language</Label>
                  <Input value={editConfig.ttsLanguage || ""} onChange={(e) => setConfigField("ttsLanguage", e.target.value.trim() || null)} placeholder="hi-IN" />
                </div>
                <div className="space-y-1.5">
                  <Label>TTS model</Label>
                  <Input value={editConfig.ttsModel || ""} onChange={(e) => setConfigField("ttsModel", e.target.value.trim() || null)} placeholder="bulbul:v3" />
                </div>
                <div className="space-y-1.5">
                  <Label>TTS speaker</Label>
                  <Input value={editConfig.ttsSpeaker || ""} onChange={(e) => setConfigField("ttsSpeaker", e.target.value.trim() || null)} placeholder="simran" />
                </div>
              </div>
            ) : null}

            <div className="grid gap-4 rounded-lg border border-border p-4 lg:grid-cols-[1fr_1.2fr]">
              <div className="space-y-1.5">
                <Label htmlFor="edit-config-webhook">Runtime config webhook URL</Label>
                <Input
                  id="edit-config-webhook"
                  value={editConfig.webhookUrl || ""}
                  onChange={(e) => setConfigField("webhookUrl", e.target.value.trim() || null)}
                  placeholder="http://calling-agent:8080/agent/config/webhook"
                />
              </div>
              {editAgent?.kind === "service" ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  <CopyField label="LIVEKIT_DASHBOARD_API_KEY" value={editAgent.apiKeyId || ""} />
                  <CopyField label="LIVEKIT_DASHBOARD_URL" value={typeof window !== "undefined" ? window.location.origin : ""} />
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                  <MessageSquareText className="size-4" />
                  <span>Human dashboard account</span>
                </div>
              )}
            </div>
          </div>
          <DialogFooter className="border-t border-border px-6 py-4">
            <Button variant="outline" onClick={closeEdit}>{t("common.cancel")}</Button>
            <Button onClick={submitEdit} disabled={savingEdit || !editIdentity.trim()}>
              {savingEdit ? "Saving..." : t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteAgent)} onOpenChange={(open) => { if (!open) setDeleteAgent(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete agent?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes {deleteAgent?.name || deleteAgent?.liveKitIdentity || "this agent"}. Agents with mapped calls are blocked to preserve call history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {deleting ? "Deleting..." : t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
