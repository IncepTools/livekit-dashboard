import { NextResponse } from "next/server"
import { isLiveKitConfigured } from "@/lib/livekit-server"
import { drainCallRoom } from "@/lib/call-lifecycle"
import { db } from "@/lib/db"
import { callsRepo } from "@/lib/db/repo"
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
    const currentStatus = String(row.get("status") ?? "")

    if (!room) {
      return NextResponse.json(
        { error: "Call is missing room." },
        { status: 400 },
      )
    }

    const sipCallId = (row.get("sipCallId") as string | null) || null
    const cleanup = await drainCallRoom({
      room,
      callId,
      sipCallId,
      reason: "agent_hangup",
    })

    await callsRepo.markCallEnded(
      callId,
      currentStatus === "active" ? "completed" : "canceled",
      "agent_hangup",
    )
    await logServerEvent({
      source: "system",
      level: "warn",
      event: "call.hangup",
      room,
      participant: (row.get("participantIdentity") as string | null) || null,
      callId: String(callId),
      sipCallId,
      message: `Agent hangup requested for call ${callId}`,
      raw: { callId, room, cleanup, previousStatus: currentStatus },
    })
    return NextResponse.json({ ok: true, cleanup })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to hang up" },
      { status: 500 },
    )
  }
}

export const POST = withApiLogging("api.calls.hangup", handlePOST)
