"use client"

import { Brain, Mic, Phone, Volume2 } from "lucide-react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  type CallRow,
  type Channel,
  asRecord,
  firstNumber,
  firstString,
  fmtMs,
  fmtMoney,
  currencyFor,
  channelTime,
  aggregateChannel,
  totalCost,
  vendorFor,
} from "@/lib/call-format"
import { useI18n } from "@/lib/i18n"
import { Signal, JsonBlock } from "./detail-pieces"

export function CostsTab({ call }: { call: CallRow }) {
  const { t } = useI18n()
  const currency = currencyFor(call.costs) || call.currency || "USD"
  const latency = asRecord(call.latency)
  const costs = asRecord(call.costs)
  const channelRow = (channel: Channel) => ({
    vendor: vendorFor(call, channel),
    amount: aggregateChannel(call, channel),
    time: channelTime(costs, channel) ?? firstNumber(latency, [`${channel}Ms`]),
    tokens: firstNumber(asRecord(costs[channel]), ["tokens"]),
    model: firstString(asRecord(costs[channel]), ["model"]),
  })
  const rows = [
    { key: "telephony", channel: t("calls.layer.telephony"), icon: Phone, ...{ vendor: vendorFor(call, "telephony"), amount: null as number | null, time: call.durationSec ? call.durationSec * 1000 : null, tokens: null as number | null, model: null as string | null } },
    { key: "stt", channel: "STT", icon: Mic, ...channelRow("stt") },
    { key: "llm", channel: "LLM", icon: Brain, ...channelRow("llm") },
    { key: "tts", channel: "TTS", icon: Volume2, ...channelRow("tts") },
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Signal label={t("calls.costs.total")} value={fmtMoney(totalCost(call), currency)} tone="neutral" />
        <Signal label="LLM" value={fmtMoney(aggregateChannel(call, "llm"), currency)} tone="neutral" />
        <Signal label="STT" value={fmtMoney(aggregateChannel(call, "stt"), currency)} tone="neutral" />
        <Signal label="TTS" value={fmtMoney(aggregateChannel(call, "tts"), currency)} tone="neutral" />
      </div>

      <div className="rounded-xl ring-1 ring-border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t("calls.costs.layer")}</TableHead>
              <TableHead>{t("calls.costs.vendorModel")}</TableHead>
              <TableHead className="text-end">{t("calls.costs.tokens")}</TableHead>
              <TableHead className="text-end">{t("calls.column.cost")}</TableHead>
              <TableHead className="text-end">{t("calls.costs.time")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const Icon = row.icon
              return (
                <TableRow key={row.key}>
                  <TableCell className="font-medium"><span className="inline-flex items-center gap-2"><Icon className="size-4 text-primary" /> {row.channel}</span></TableCell>
                  <TableCell className="text-sm">
                    {row.vendor}{row.model ? <span className="text-muted-foreground"> · {row.model}</span> : null}
                  </TableCell>
                  <TableCell className="text-end text-sm tabular-nums">{row.tokens ?? "-"}</TableCell>
                  <TableCell className="text-end text-sm tabular-nums">{row.amount === null ? "-" : fmtMoney(row.amount, currency)}</TableCell>
                  <TableCell className="text-end text-sm tabular-nums">{fmtMs(row.time)}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      <JsonBlock title={t("calls.costs.payloadTitle")} value={{ vendor: call.vendor, costs: call.costs, latency: call.latency, quality: call.quality }} />
    </div>
  )
}
