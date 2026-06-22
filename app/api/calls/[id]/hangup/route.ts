import { NextResponse } from "next/server"
import { isLiveKitConfigured, getRoomService } from "@/lib/livekit-server"
import { db } from "@/lib/db"
import { markCallEnded } from "@/lib/db/repo"
import { logServerEvent, withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type Ctx = { params: Promise<{ id: string }> }

async function handlePOST(_req: Request, ctx: Ctx) {
  if (!isLiveKitConfigured()) {
    return NextResponse.json(
      { error: "LiveKit is not configured." },
      { status: 400 },
    )
  }

  const { id } = await ctx.params
  const callId = Number(id)
  if (!Number.isFinite(callId) || callId <= 0) {
    return NextResponse.json({ error: "Invalid call id." }, { status: 400 })
  }

  try {
    const { Call } = await db()
    const row = await Call.findByPk(callId)
    if (!row)
      return NextResponse.json({ error: "Call not found." }, { status: 404 })

    const room = (row.get("room") as string | null) || null
    const participantIdentity =
      (row.get("participantIdentity") as string | null) || null
    const currentStatus = String(row.get("status") ?? "")

    if (!room || !participantIdentity) {
      return NextResponse.json(
        { error: "Call is missing room or participant identity." },
        { status: 400 },
      )
    }

    const svc = getRoomService()
    await svc.removeParticipant(room, participantIdentity)

    await markCallEnded(
      callId,
      currentStatus === "active" ? "completed" : "canceled",
      "agent_hangup",
    )
    await logServerEvent({
      source: "system",
      level: "warn",
      event: "call.hangup",
      room,
      participant: participantIdentity,
      callId: String(callId),
      sipCallId: (row.get("sipCallId") as string | null) || null,
      message: `Agent hangup requested for call ${callId}`,
      raw: { callId, room, participantIdentity, previousStatus: currentStatus },
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to hang up" },
      { status: 500 },
    )
  }
}

export const POST = withApiLogging("api.calls.hangup", handlePOST)
