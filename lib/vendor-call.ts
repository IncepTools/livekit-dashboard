import type { CallDirection, CallStatus } from "@/lib/db/models/call"
import type { UpsertCallInput } from "@/lib/db/repo"
import { normalizeDialNumber } from "@/lib/phone-number"

type JsonRecord = Record<string, unknown>

/** Canonicalize a dialable number (+91…); leave extensions/non-numbers as-is. */
function dialNumber(value: string | undefined): string | null {
  if (!value) return null
  const result = normalizeDialNumber(value)
  return result.ok ? result.value : value
}

export interface VendorCallMappingRow {
  requirement: "required" | "recommended" | "optional"
  vendorKeys: string[]
  appFields: string[]
  purpose: string
}

export interface NormalizedVendorCallData {
  match: {
    sipCallId?: string | null
    room?: string | null
    participantIdentity?: string | null
  }
  patch: Partial<UpsertCallInput> & { direction?: CallDirection }
  vendorData: VendorCallDataInput
}

export interface VendorCallDataInput {
  vendorCallId: string | null
  agentVendorId: string | null
  agentName: string | null
  agentUniqueId: string | null
  agentPhoneNumber: string | null
  phoneName: string | null
  userName: string | null
  apiKey: string | null
  campaignStatus: string | null
  fallbackRule: string | null
  transferType: string | null
  transferredTo: string | null
  participantAgentName: string | null
  participantNumber: string | null
  pickupTime: string | null
  exitStatus: string | null
  dialCount: string | null
  dialDid: string | null
  uui: string | null
  wrapUpDuration: string | null
  holdDuration: string | null
  confDuration: string | null
  audioFile: string | null
  callerConfAudioFile: string | null
  raw: unknown
}

export const vendorCallMapping: VendorCallMappingRow[] = [
  {
    requirement: "optional",
    vendorKeys: ["monitorUCID", "CallID", "UCID"],
    appFields: ["vendor_call_data.vendorCallId"],
    purpose: "Vendor-side id for audit/debugging only; dashboard matching uses phone number and timings.",
  },
  {
    requirement: "required",
    vendorKeys: ["CallerID"],
    appFields: ["calls.fromNumber", "customers.phone"],
    purpose: "Primary matching key for finding the dashboard call and customer rollups.",
  },
  {
    requirement: "recommended",
    vendorKeys: ["DialedNumber", "Did", "DialDID"],
    appFields: ["calls.toNumber"],
    purpose: "Destination, DID, or agent extension reached by the caller.",
  },
  {
    requirement: "recommended",
    vendorKeys: ["StartTime", "EndTime", "CallDuration", "Duration", "TimeToAnswer"],
    appFields: ["calls.startedAt", "calls.endedAt", "calls.durationSec", "calls.talkDurationSec", "calls.waitDurationSec"],
    purpose: "Lifecycle, total duration, talk time, and wait time metrics.",
  },
  {
    requirement: "recommended",
    vendorKeys: ["Status", "DialStatus", "CustomerStatus", "AgentStatus"],
    appFields: ["calls.status"],
    purpose: "Dashboard status and final call outcome.",
  },
  {
    requirement: "recommended",
    vendorKeys: ["AudioFile", "CallerConfAudioFile"],
    appFields: ["call_recordings.url"],
    purpose: "Recording playback in the call detail page.",
  },
  {
    requirement: "optional",
    vendorKeys: ["AgentID", "AgentName", "AgentPhoneNumber", "AgentUniqueID", "PhoneName"],
    appFields: ["vendor_call_data.*"],
    purpose: "Preserved as vendor metadata only; does not create agents or claim call ownership.",
  },
  {
    requirement: "optional",
    vendorKeys: ["CampaignName", "Skill", "CampaignStatus", "FallBackRule"],
    appFields: ["calls.campaignName", "calls.queueName", "vendor_call_data.*"],
    purpose: "Campaign and skill filters plus vendor routing metadata.",
  },
  {
    requirement: "optional",
    vendorKeys: ["Disposition", "Comments", "HangupBy", "Location"],
    appFields: ["calls.disposition", "calls.notes", "calls.disconnectReason", "calls.region"],
    purpose: "CRM outcome, notes, hangup source, and location/region.",
  },
  {
    requirement: "optional",
    vendorKeys: ["Apikey", "UserName", "TransferType", "TransferredTo", "UUI", "DialCount", "WrapUpDuration", "HoldDuration", "ConfDuration"],
    appFields: ["vendor_call_data.*"],
    purpose: "Vendor-specific details preserved without adding call-table columns.",
  },
]

function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function str(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() || undefined
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return undefined
}

function first(root: JsonRecord, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = root[key]
    const text = str(value)
    if (text) return text
  }
  return undefined
}

function seconds(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value
  const text = str(value)
  if (!text) return undefined
  const numeric = Number(text)
  if (Number.isFinite(numeric)) return numeric
  const parts = text.split(":").map((part) => Number(part))
  if (parts.length < 2 || parts.length > 3 || parts.some((part) => !Number.isFinite(part))) return undefined
  const [hours, minutes, sec] = parts.length === 3 ? parts : [0, parts[0], parts[1]]
  return hours * 3600 + minutes * 60 + sec
}

function dateValue(value: unknown): Date | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value
  const text = str(value)
  if (!text) return undefined
  const parsed = new Date(text.includes("T") ? text : text.replace(" ", "T"))
  return Number.isNaN(parsed.getTime()) ? undefined : parsed
}

function direction(value: string | undefined): CallDirection | undefined {
  const normalized = value?.toLowerCase()
  if (normalized === "inbound" || normalized === "inboundcall" || normalized === "in") return "inbound"
  if (normalized === "outbound" || normalized === "outboundcall" || normalized === "out") return "outbound"
  return undefined
}

function status(value: string | undefined, endedAt?: Date): CallStatus | undefined {
  const normalized = value?.toLowerCase().replace(/[\s-]+/g, "_")
  if (!normalized) return endedAt ? "completed" : undefined
  if (normalized === "answered") return endedAt ? "completed" : "active"
  if (normalized === "completed" || normalized === "complete") return "completed"
  if (normalized === "ringing" || normalized === "created" || normalized === "active") return normalized
  if (normalized === "busy") return "busy"
  if (normalized === "failed" || normalized === "failure") return "failed"
  if (normalized === "no_answer" || normalized === "noanswer" || normalized === "not_answered") return "no_answer"
  if (normalized === "canceled" || normalized === "cancelled") return "canceled"
  if (normalized === "dropped") return "dropped"
  return undefined
}

function recording(url: string | undefined, durationSec: number | undefined): JsonRecord[] | undefined {
  if (!url) return undefined
  return [{
    url,
    kind: "audio",
    mimeType: url.toLowerCase().endsWith(".mp3") ? "audio/mpeg" : undefined,
    durationSec,
  }]
}

export async function normalizeVendorCallWebhook(input: Record<string, unknown>): Promise<NormalizedVendorCallData> {
  const body = isRecord(input) ? input : {}
  const vendorCallId = first(body, ["monitorUCID", "CallID", "UCID", "callId", "sipCallId"])
  const startedAt = dateValue(body.StartTime)
  const endedAt = dateValue(body.EndTime)
  const talkDurationSec = seconds(body.Duration)
  const totalDurationSec = seconds(body.CallDuration) ?? talkDurationSec
  const waitDurationSec = seconds(body.TimeToAnswer)
  const audioFile = first(body, ["AudioFile"])
  const callerConfAudioFile = first(body, ["CallerConfAudioFile"])
  const vendorData: VendorCallDataInput = {
    vendorCallId: vendorCallId ?? null,
    agentVendorId: first(body, ["AgentID"]) ?? null,
    agentName: first(body, ["AgentName", "ParticipantAgentName"]) ?? null,
    agentUniqueId: first(body, ["AgentUniqueID"]) ?? null,
    agentPhoneNumber: first(body, ["AgentPhoneNumber"]) ?? null,
    phoneName: first(body, ["PhoneName"]) ?? null,
    userName: first(body, ["UserName"]) ?? null,
    apiKey: first(body, ["Apikey", "apiKey"]) ?? null,
    campaignStatus: first(body, ["CampaignStatus"]) ?? null,
    fallbackRule: first(body, ["FallBackRule"]) ?? null,
    transferType: first(body, ["TransferType"]) ?? null,
    transferredTo: first(body, ["TransferredTo"]) ?? null,
    participantAgentName: first(body, ["ParticipantAgentName"]) ?? null,
    participantNumber: first(body, ["ParticipantNumber"]) ?? null,
    pickupTime: first(body, ["PickupTime"]) ?? null,
    exitStatus: first(body, ["ExitStatus"]) ?? null,
    dialCount: first(body, ["DialCount"]) ?? null,
    dialDid: first(body, ["DialDID"]) ?? null,
    uui: first(body, ["UUI"]) ?? null,
    wrapUpDuration: first(body, ["WrapUpDuration"]) ?? null,
    holdDuration: first(body, ["HoldDuration"]) ?? null,
    confDuration: first(body, ["ConfDuration"]) ?? null,
    audioFile: audioFile ?? null,
    callerConfAudioFile: callerConfAudioFile ?? null,
    raw: body,
  }

  const patch: Partial<UpsertCallInput> & { direction?: CallDirection } = {
    direction: direction(first(body, ["Type", "Direction"])) ?? "inbound",
    status: status(first(body, ["Status", "DialStatus", "CustomerStatus", "AgentStatus"]), endedAt),
    fromNumber: dialNumber(first(body, ["CallerID"])),
    toNumber: dialNumber(first(body, ["DialedNumber", "Did", "DialDID"])),
    region: first(body, ["Location"]) ?? null,
    startedAt: startedAt ?? null,
    endedAt: endedAt ?? null,
    durationSec: totalDurationSec ?? null,
    totalDurationSec: totalDurationSec ?? null,
    talkDurationSec: talkDurationSec ?? null,
    waitDurationSec: waitDurationSec ?? null,
    disconnectReason: first(body, ["HangupBy"]) ?? null,
    customerId: first(body, ["DataUniqueId"]) ?? null,
    customerPhone: dialNumber(first(body, ["CallerID", "ParticipantNumber"])),
    queueName: first(body, ["Skill"]) ?? null,
    campaignName: first(body, ["CampaignName"]) ?? null,
    disposition: first(body, ["Disposition"]) ?? null,
    notes: first(body, ["Comments"]) ?? null,
    recordings: recording(audioFile ?? callerConfAudioFile, talkDurationSec ?? totalDurationSec),
  }

  return {
    match: {
      sipCallId: null,
      room: first(body, ["room", "Room"]) ?? null,
      participantIdentity: first(body, ["participant", "Participant"]) ?? null,
    },
    patch,
    vendorData,
  }
}
