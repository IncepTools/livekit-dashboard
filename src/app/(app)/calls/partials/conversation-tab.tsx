"use client"

import { Bot, Brain, MessageSquareText, Mic, UserRound, Volume2 } from "lucide-react"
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
  currencyFor,
  channelAmount,
  channelTime,
  channelVendor,
  transcriptRows,
} from "@/lib/call-format"
import { useI18n } from "@/lib/i18n"
import { CostCell } from "./detail-pieces"

export function ConversationTab({ call }: { call: CallRow }) {
  const { t } = useI18n()
  const messages = transcriptRows(call)
  if (!messages.length) {
    return <EmptyState icon={MessageSquareText} title={t("calls.conversation.emptyTitle")} description={t("calls.conversation.emptyDescription")} />
  }
  return (
    <ScrollArea className="h-[620px] pe-3">
      <div className="space-y-3">
        {messages.map((message, index) => <MessageBubble key={String(message.id ?? index)} message={message} />)}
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
  const text = firstString(message, ["text", "content", "message"]) || ""
  const sentiment = firstString(message, ["sentiment"])
  const tokens = firstNumber(message, ["tokens", "totalTokens", "llmTokens"])

  return (
    <div className={cn("rounded-xl ring-1 ring-border p-3", isAgent ? "bg-primary/5" : "bg-accent/35")}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className={cn("size-7 rounded-lg grid place-items-center ring-1", isAgent ? "bg-primary/10 ring-primary/20" : "bg-card ring-border")}>
            {isAgent ? <Bot className="size-3.5 text-primary" /> : <UserRound className="size-3.5 text-muted-foreground" />}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold capitalize">{role}</div>
            <div className="text-[11px] text-muted-foreground font-mono truncate">{at ? fmtDate(at) : "-"}</div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {tokens !== null && <Badge variant="outline" className="text-[10px]">{tokens} {t("calls.conversation.tokensSuffix")}</Badge>}
          {sentiment && <Badge variant="outline">{sentiment}</Badge>}
        </div>
      </div>
      <p className="mt-3 text-sm leading-6 whitespace-pre-wrap">{text}</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <CostCell icon={Mic} label="STT" amount={channelAmount(costs, "stt")} time={channelTime(costs, "stt") ?? firstNumber(latency, ["sttMs"])} vendor={channelVendor(costs, "stt") || firstString(vendor, ["stt"])} currency={currencyFor(costs)} />
        <CostCell icon={Brain} label="LLM" amount={channelAmount(costs, "llm")} time={channelTime(costs, "llm") ?? firstNumber(latency, ["llmMs", "firstTokenMs"])} vendor={channelVendor(costs, "llm") || firstString(vendor, ["llm"])} currency={currencyFor(costs)} />
        <CostCell icon={Volume2} label="TTS" amount={channelAmount(costs, "tts")} time={channelTime(costs, "tts") ?? firstNumber(latency, ["ttsMs"])} vendor={channelVendor(costs, "tts") || firstString(vendor, ["tts"])} currency={currencyFor(costs)} />
      </div>
    </div>
  )
}
