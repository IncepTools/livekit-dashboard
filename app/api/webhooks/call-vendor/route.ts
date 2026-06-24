import { NextResponse } from "next/server"
import { findCallForVendorPhoneTime, mergeCallData, upsertVendorCallData } from "@/lib/db/repo"
import { normalizeVendorCallWebhook, vendorCallMapping } from "@/lib/vendor-call"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

async function handlePOST(req: Request) {
  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 })
  }

  try {
    const normalized = await normalizeVendorCallWebhook(body)
    const phone = normalized.patch.customerPhone ?? normalized.patch.fromNumber ?? normalized.patch.toNumber ?? null
    if (!phone) {
      return NextResponse.json({
        error: "Customer phone is required for vendor call matching.",
        requiredKeys: ["CallerID"],
      }, { status: 400 })
    }

    const existing = await findCallForVendorPhoneTime({
      phone,
      fromNumber: normalized.patch.fromNumber,
      toNumber: normalized.patch.toNumber,
      startedAt: normalized.patch.startedAt,
      endedAt: normalized.patch.endedAt,
    })
    const match = existing?.id ? { id: Number(existing.id) } : normalized.match
    const call = await mergeCallData(match, normalized.patch)
    if (typeof call.id === "number") {
      await upsertVendorCallData(call.id, normalized.vendorData as unknown as Record<string, unknown>)
    }
    return NextResponse.json({ ok: true, callId: call.id ?? null, vendorCallId: normalized.vendorData.vendorCallId ?? null, matchedBy: existing ? "phone_time" : "created" })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to store vendor call data" }, { status: 500 })
  }
}

export async function GET() {
  return NextResponse.json({
    info: "POST calling-vendor callback JSON here. This is vendor data enrichment for Calls CRM, not a LiveKit webhook body.",
    required: vendorCallMapping.filter((row) => row.requirement === "required"),
    recommended: vendorCallMapping.filter((row) => row.requirement === "recommended"),
    optional: vendorCallMapping.filter((row) => row.requirement === "optional"),
    sample: {
      monitorUCID: 31182286668033899,
      Type: "InBound",
      CallerID: "918708504000",
      DialedNumber: "512128",
      Status: "Answered",
      StartTime: "2026-06-24 13:07:49",
      EndTime: "2026-06-24 13:08:08",
      CallDuration: "00:00:19",
      Duration: "00:00:11",
      TimeToAnswer: "00:00:08",
      AgentID: "jaspal.kaur@finvasia.in",
      AgentName: "Jaspal Kaur",
      AgentPhoneNumber: "512128",
      AgentUniqueID: 276378,
      CampaignName: "VoiceBOT_918065740683",
      Skill: "VoiceBOT",
      Disposition: "Test call__Internal testing purpose",
      Comments: "Test call/Internal testing purpose",
      AudioFile: "https://example.com/call.mp3",
    },
    normalizedShape: {
      matching: ["CallerID + StartTime/EndTime time window"],
      call: ["direction", "status", "fromNumber", "toNumber", "startedAt", "endedAt", "durationSec", "talkDurationSec", "waitDurationSec", "campaignName", "queueName", "disposition", "notes"],
      customer: ["phone from CallerID"],
      agent: ["vendor AgentID/AgentName stored only in vendor_call_data"],
      recordings: ["AudioFile -> call_recordings.url"],
      vendorData: ["monitorUCID/CallID/UCID and vendor-specific fields -> vendor_call_data one-to-one row"],
    },
  })
}

export const POST = withApiLogging("api.webhooks.call_vendor", handlePOST)
