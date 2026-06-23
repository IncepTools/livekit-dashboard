import { type CallRow, labelsFrom } from "@/lib/call-format"

export function humanizeEvent(event: string): string {
  return event
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

export function initForm(call: CallRow) {
  return {
    status: call.status || "active",
    customerName: call.customerName || "",
    customerPhone: call.customerPhone || "",
    customerEmail: call.customerEmail || "",
    customerCompany: call.customerCompany || "",
    agentName: call.agentName || "",
    queueName: call.queueName || "",
    campaignName: call.campaignName || "",
    language: call.language || "",
    intent: call.intent || "",
    disposition: call.disposition || "",
    priority: call.priority || "normal",
    sentiment: call.sentiment || "neutral",
    summary: call.summary || "",
    notes: call.notes || "",
    flags: labelsFrom(call.flags).join(", "),
    tags: labelsFrom(call.tags).join(", "),
  }
}
