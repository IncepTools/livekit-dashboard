"use client"

import { ExternalLink, Headphones, PhoneCall, Router, UserRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { type CallRow, asRecord } from "@/lib/call-format"
import { InfoCard, JsonBlock } from "./detail-pieces"

function text(value: unknown): string {
  if (typeof value === "string" && value.trim()) return value.trim()
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return "-"
}

function url(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return /^https?:\/\//i.test(trimmed) ? trimmed : null
}

export function VendorTab({ call }: { call: CallRow }) {
  const vendor = asRecord(call.vendorData)
  const raw = asRecord(vendor.raw)
  const audioFile = url(vendor.audioFile)
  const callerConfAudioFile = url(vendor.callerConfAudioFile)

  if (Object.keys(vendor).length === 0) {
    return (
      <EmptyState
        icon={PhoneCall}
        title="No vendor data"
        description="Calling-vendor webhook fields will appear here after they are matched to this call."
      />
    )
  }

  const identityRows: Array<[string, string]> = [
    ["Vendor call id", text(vendor.vendorCallId)],
    ["User name", text(vendor.userName)],
    ["API key", text(vendor.apiKey)],
    ["Campaign status", text(vendor.campaignStatus)],
  ]
  const agentRows: Array<[string, string]> = [
    ["Vendor agent id", text(vendor.agentVendorId)],
    ["Agent name", text(vendor.agentName)],
    ["Agent unique id", text(vendor.agentUniqueId)],
    ["Agent phone", text(vendor.agentPhoneNumber)],
    ["Phone name", text(vendor.phoneName)],
  ]
  const routingRows: Array<[string, string]> = [
    ["Fallback rule", text(vendor.fallbackRule)],
    ["Transfer type", text(vendor.transferType)],
    ["Transferred to", text(vendor.transferredTo)],
    ["Participant agent", text(vendor.participantAgentName)],
    ["Participant number", text(vendor.participantNumber)],
    ["Exit status", text(vendor.exitStatus)],
    ["UUI", text(vendor.uui)],
  ]
  const timingRows: Array<[string, string]> = [
    ["Pickup time", text(vendor.pickupTime)],
    ["Wrap up", text(vendor.wrapUpDuration)],
    ["Hold", text(vendor.holdDuration)],
    ["Conference", text(vendor.confDuration)],
    ["Dial count", text(vendor.dialCount)],
    ["Dial DID", text(vendor.dialDid)],
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <InfoCard icon={PhoneCall} title="Vendor call" rows={identityRows} mono />
        <InfoCard icon={UserRound} title="Vendor agent" rows={agentRows} mono />
        <InfoCard icon={Router} title="Routing and transfer" rows={routingRows} mono />
        <InfoCard icon={Headphones} title="Durations and dialing" rows={timingRows} mono />
      </div>

      {(audioFile || callerConfAudioFile) && (
        <div className="rounded-xl bg-card ring-1 ring-border p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Headphones className="size-4 text-primary" /> Vendor recordings
          </div>
          <div className="grid gap-3">
            {audioFile && (
              <div className="space-y-2 rounded-lg bg-background/50 p-3 ring-1 ring-border">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs font-medium">Agent/customer audio</div>
                  <Button asChild variant="outline" size="sm">
                    <a href={audioFile} target="_blank" rel="noreferrer"><ExternalLink className="size-4" /> Open</a>
                  </Button>
                </div>
                <audio controls src={audioFile} className="w-full" />
              </div>
            )}
            {callerConfAudioFile && (
              <div className="space-y-2 rounded-lg bg-background/50 p-3 ring-1 ring-border">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs font-medium">Conference audio</div>
                  <Button asChild variant="outline" size="sm">
                    <a href={callerConfAudioFile} target="_blank" rel="noreferrer"><ExternalLink className="size-4" /> Open</a>
                  </Button>
                </div>
                <audio controls src={callerConfAudioFile} className="w-full" />
              </div>
            )}
          </div>
        </div>
      )}

      <JsonBlock title="Vendor raw payload" value={Object.keys(raw).length ? raw : vendor} />
    </div>
  )
}
