/**
 * Vendor call-data repository — the one-to-one vendor_call_data row that
 * enriches a call with the calling vendor's own fields (agent ids, dial counts,
 * audio files, …). Upsert keyed on callId. Exposed as the `vendorRepo` singleton.
 */

import { db } from "@/lib/db"
import { str, stripUndefined } from "@/lib/db/json"

class VendorRepository {
  async upsertVendorCallData(callId: number, input: Record<string, unknown>) {
    const { VendorCallData } = await db()
    const next = stripUndefined({
      callId,
      vendorCallId: str(input.vendorCallId),
      agentVendorId: str(input.agentVendorId),
      agentName: str(input.agentName),
      agentUniqueId: str(input.agentUniqueId),
      agentPhoneNumber: str(input.agentPhoneNumber),
      phoneName: str(input.phoneName),
      userName: str(input.userName),
      apiKey: str(input.apiKey),
      campaignStatus: str(input.campaignStatus),
      fallbackRule: str(input.fallbackRule),
      transferType: str(input.transferType),
      transferredTo: str(input.transferredTo),
      participantAgentName: str(input.participantAgentName),
      participantNumber: str(input.participantNumber),
      pickupTime: str(input.pickupTime),
      exitStatus: str(input.exitStatus),
      dialCount: str(input.dialCount),
      dialDid: str(input.dialDid),
      uui: str(input.uui),
      wrapUpDuration: str(input.wrapUpDuration),
      holdDuration: str(input.holdDuration),
      confDuration: str(input.confDuration),
      audioFile: str(input.audioFile),
      callerConfAudioFile: str(input.callerConfAudioFile),
      raw: input.raw ?? null,
    })
    const existing = await VendorCallData.findOne({ where: { callId } })
    if (existing) {
      await existing.update(next as never)
      return existing.toJSON()
    }
    const created = await VendorCallData.create(next as never)
    return created.toJSON()
  }
}

export const vendorRepo = new VendorRepository()
