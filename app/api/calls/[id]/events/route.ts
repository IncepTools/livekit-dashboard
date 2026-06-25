import { NextResponse } from "next/server"
import { callsRepo } from "@/lib/db/repo"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type Ctx = { params: Promise<{ id: string }> }

async function handleGET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params
  const callId = Number(id)
  if (!Number.isFinite(callId) || callId <= 0) {
    return NextResponse.json({ error: "Invalid call id." }, { status: 400 })
  }
  const call = await callsRepo.getCallById(callId)
  if (!call) return NextResponse.json({ error: "Call not found." }, { status: 404 })

  const events = await callsRepo.listCallEvents({
    id: callId,
    sipCallId: (call.sipCallId as string | null) ?? null,
    room: (call.room as string | null) ?? null,
    participantIdentity: (call.participantIdentity as string | null) ?? null,
  })
  return NextResponse.json({ events })
}

export const GET = withApiLogging("api.calls.events", handleGET)
