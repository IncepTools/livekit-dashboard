"use client"

import { useEffect, useMemo, useRef } from "react"
import { Bot, Brain, Cpu, MessageSquareText, Mic, UserRound, Volume2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { EmptyState } from "@/components/ui/empty-state"
import { cn } from "@/lib/utils"
import {
  type CallRow,
  type JsonRecord,
  asRecord,
  firstString,
  firstNumber,
  fmtDate,
  fmtMoney,
  fmtMs,
  currencyFor,
  channelAmount,
  channelTime,
  channelVendor,
  transcriptRows,
} from "@/lib/call-format"
import { useI18n } from "@/lib/i18n"

export function ConversationTab({ call }: { call: CallRow }) {
  const { t } = useI18n()
  const messages = transcriptRows(call)
  const bottomRef = useRef<HTMLDivElement | null>(null)
  const messageKey = useMemo(
    () => messages.map((message, index) => String(message.id ?? message.at ?? `${index}-${message.text ?? ""}`)).join("|"),
    [messages],
  )

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ block: "end" })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [messageKey])

  if (!messages.length) {
    return <EmptyState icon={MessageSquareText} title={t("calls.conversation.emptyTitle")} description={t("calls.conversation.emptyDescription")} />
  }
  return (
    <ScrollArea className="h-[680px] pe-3">
      <div className="space-y-5 pb-2">
        {messages.map((message, index) => <MessageBubble key={String(message.id ?? index)} message={message} />)}
        <div ref={bottomRef} className="h-px" />
      </div>
    </ScrollArea>
  )
}

function MessageBubble({ message }: { message: JsonRecord }) {
  const { t } = useI18n()
  const role = firstString(message, ["role", "speaker", "type"]) || t("calls.conversation.messageRole")
  const isAgent = /agent|assistant|bot|system/i.test(role)
  const at = firstString(message, ["at", "time", "timestamp", "ts"])
  const costs = asRecord(message.costs)
  const latency = asRecord(message.latency)
  const vendor = asRecord(message.vendor)
  const systemStats = asRecord(message.systemStats)
  const text = firstString(message, ["text", "content", "message"]) || ""
  const sentiment = firstString(message, ["sentiment"])
  const llm = asRecord(costs.llm)
  const tokens = firstNumber(message, ["tokens", "totalTokens", "llmTokens"]) ?? firstNumber(llm, ["tokens"])
  const inputTokens = firstNumber(message, ["inputTokens"]) ?? firstNumber(llm, ["inputTokens"])
  const outputTokens = firstNumber(message, ["outputTokens"]) ?? firstNumber(llm, ["outputTokens"])
  const cachedTokens = firstNumber(message, ["cachedTokens"]) ?? firstNumber(llm, ["cachedTokens"])
  const tokenEstimated = message.tokenEstimated === true || llm.estimated === true
  const currency = currencyFor(costs)
  const totalAmount = (["stt", "llm", "tts"] as const)
    .map((channel) => channelAmount(costs, channel))
    .filter((value): value is number => value !== null)
    .reduce((sum, value) => sum + value, 0)
  const hasAmount = totalAmount > 0
  const sttSeconds = firstNumber(message, ["sttSeconds"]) ?? firstNumber(asRecord(costs.stt), ["seconds"])
  const ttsChars = firstNumber(message, ["ttsChars"]) ?? firstNumber(asRecord(costs.tts), ["chars"])
  const cpu = firstNumber(systemStats, ["cpu"])
  const ram = firstNumber(systemStats, ["ramMB"])

  return (
    <div className={cn("flex gap-3", isAgent ? "justify-end" : "justify-start")}>
      {!isAgent && <Avatar isAgent={false} />}
      <div className={cn("max-w-[min(760px,calc(100%-3rem))] space-y-2", isAgent && "items-end")}>
        <div className={cn(
          "rounded-2xl px-4 py-3 shadow-sm ring-1",
          isAgent
            ? "rounded-tr-sm bg-sky-50 text-slate-950 ring-sky-200/70 dark:bg-sky-950/30 dark:text-sky-50 dark:ring-sky-800/50"
            : "rounded-tl-sm bg-card ring-border",
        )}>
          <div className="mb-2 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className={cn("text-xs font-semibold capitalize", isAgent ? "text-sky-900 dark:text-sky-100" : "text-foreground")}>{role}</span>
              {sentiment && <Badge variant={isAgent ? "secondary" : "outline"} className="h-5 px-1.5 text-[10px]">{sentiment}</Badge>}
            </div>
            <span className={cn("shrink-0 text-[11px] tabular-nums", isAgent ? "text-sky-900/65 dark:text-sky-100/65" : "text-muted-foreground")}>{at ? fmtDate(at) : "-"}</span>
          </div>
          <p className="text-sm leading-6 whitespace-pre-wrap">{text}</p>
        </div>

        <div className={cn("grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4", isAgent && "justify-items-end")}>
          <MetricBox
            icon={Mic}
            label="STT"
            amount={channelAmount(costs, "stt")}
            currency={currency}
            vendor={channelVendor(costs, "stt") || firstString(vendor, ["stt"])}
            rows={[
              ["Time", fmtMs(channelTime(costs, "stt") ?? firstNumber(latency, ["sttMs"]))],
              ["Audio", sttSeconds ? `${sttSeconds.toFixed(1)}s` : "-"],
            ]}
          />
          <MetricBox
            icon={Brain}
            label="LLM"
            amount={channelAmount(costs, "llm")}
            currency={currency}
            vendor={channelVendor(costs, "llm") || firstString(vendor, ["llm"])}
            rows={[
              ["Time", fmtMs(channelTime(costs, "llm") ?? firstNumber(latency, ["llmMs", "firstTokenMs"]))],
              ["Tokens", tokens !== null ? `${tokens}${tokenEstimated ? " est" : ""}` : "-"],
              ["In/Out", `${inputTokens ?? "-"} / ${outputTokens ?? "-"}`],
              ["Cache", String(cachedTokens ?? 0)],
            ]}
          />
          <MetricBox
            icon={Volume2}
            label="TTS"
            amount={channelAmount(costs, "tts")}
            currency={currency}
            vendor={channelVendor(costs, "tts") || firstString(vendor, ["tts"])}
            rows={[
              ["Time", fmtMs(channelTime(costs, "tts") ?? firstNumber(latency, ["ttsMs"]))],
              ["Chars", ttsChars ? String(ttsChars) : "-"],
            ]}
          />
          <MetricBox
            icon={Cpu}
            label="System"
            amount={hasAmount ? totalAmount : null}
            currency={currency}
            vendor={firstString(systemStats, ["network"])}
            rows={[
              ["CPU", cpu !== null ? `${cpu.toFixed(1)}%` : "-"],
              ["RAM", ram !== null ? `${Math.round(ram)} MB` : "-"],
            ]}
          />
        </div>
      </div>
      {isAgent && <Avatar isAgent />}
    </div>
  )
}

function Avatar({ isAgent }: { isAgent: boolean }) {
  return (
    <div className={cn("mt-1 size-9 shrink-0 rounded-full grid place-items-center ring-1", isAgent ? "bg-sky-50 ring-sky-200 dark:bg-sky-950/30 dark:ring-sky-800/50" : "bg-card ring-border")}>
      {isAgent ? <Bot className="size-3.5 text-sky-700 dark:text-sky-300" /> : <UserRound className="size-3.5 text-muted-foreground" />}
    </div>
  )
}

function MetricBox({
  icon: Icon,
  label,
  amount,
  currency,
  vendor,
  rows,
}: {
  icon: React.ElementType
  label: string
  amount: number | null
  currency: string
  vendor: string | null
  rows: Array<[string, string]>
}) {
  return (
    <div className="w-full min-w-0 rounded-lg border bg-background/80 p-2.5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Icon className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="text-[11px] font-semibold text-foreground">{label}</span>
        </div>
        <span className="shrink-0 text-[11px] font-semibold tabular-nums text-foreground">{fmtMoney(amount, currency)}</span>
      </div>
      <div className="mt-2 space-y-1">
        {rows.map(([key, value]) => (
          <div key={key} className="flex items-center justify-between gap-2 text-[11px]">
            <span className="shrink-0 text-muted-foreground">{key}</span>
            <span className="min-w-0 truncate text-right tabular-nums text-foreground" title={value}>{value}</span>
          </div>
        ))}
      </div>
      <div className="mt-1 truncate text-[11px] text-muted-foreground" title={vendor || undefined}>{vendor || "-"}</div>
    </div>
  )
}
