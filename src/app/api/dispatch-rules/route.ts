import { NextResponse } from "next/server"
import { isLiveKitConfigured, getSipClient } from "@/lib/livekit-server"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

function tsToIso(ts?: { seconds: bigint; nanos: number }): string | null {
  if (!ts) return null
  return new Date(Number(ts.seconds) * 1000 + Math.floor(ts.nanos / 1e6)).toISOString()
}

function mapRule(r: any) {
  const inner = r.rule?.rule
  let type = "unknown"
  let roomName = ""
  let roomPrefix = ""
  let pin = ""

  if (inner?.case === "dispatchRuleDirect") {
    type = "direct"
    roomName = inner.value?.roomName ?? ""
    pin = inner.value?.pin ?? ""
  } else if (inner?.case === "dispatchRuleIndividual") {
    type = "individual"
    roomPrefix = inner.value?.roomPrefix ?? ""
    pin = inner.value?.pin ?? ""
  }

  return {
    id: r.sipDispatchRuleId,
    name: r.name,
    metadata: r.metadata,
    type,
    roomName,
    roomPrefix,
    pin,
    trunkIds: r.trunkIds ?? [],
    hidePhoneNumber: Boolean(r.hidePhoneNumber),
    createdAt: tsToIso(r.createdAt),
  }
}

async function handleGET(_req: Request) {
  if (!isLiveKitConfigured()) {
    return NextResponse.json({ error: "LiveKit is not configured." }, { status: 400 })
  }

  try {
    const sip = getSipClient()
    const rules = await sip.listSipDispatchRule()
    return NextResponse.json({ rules: rules.map(mapRule) })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unknown error" },
      { status: 500 },
    )
  }
}

async function handlePOST(req: Request) {
  if (!isLiveKitConfigured()) {
    return NextResponse.json({ error: "LiveKit is not configured." }, { status: 400 })
  }

  try {
    const body = await req.json()
    const { type, pin } = body

    const sip = getSipClient()
    const trunkIds: string[] = Array.isArray(body.trunkIds)
      ? body.trunkIds.filter(Boolean)
      : []

    const opts = {
      name: body.name || undefined,
      metadata: body.metadata || undefined,
      trunkIds: trunkIds.length ? trunkIds : undefined,
      hidePhoneNumber: body.hidePhoneNumber ?? undefined,
    }

    if (type === "direct") {
      if (!body.roomName) {
        return NextResponse.json({ error: "roomName is required for direct rules." }, { status: 400 })
      }
      const rule = await sip.createSipDispatchRule(
        { type: "direct", roomName: body.roomName, pin: pin || undefined },
        opts,
      )
      return NextResponse.json({ rule: mapRule(rule) })
    }

    if (type === "individual") {
      if (!body.roomPrefix) {
        return NextResponse.json({ error: "roomPrefix is required for individual rules." }, { status: 400 })
      }
      const rule = await sip.createSipDispatchRule(
        { type: "individual", roomPrefix: body.roomPrefix, pin: pin || undefined },
        opts,
      )
      return NextResponse.json({ rule: mapRule(rule) })
    }

    return NextResponse.json({ error: `Unknown rule type: ${type}` }, { status: 400 })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unknown error" },
      { status: 500 },
    )
  }
}

async function handleDELETE(req: Request) {
  if (!isLiveKitConfigured()) {
    return NextResponse.json({ error: "LiveKit is not configured." }, { status: 400 })
  }

  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get("id")
    if (!id) {
      return NextResponse.json({ error: "Dispatch rule id is required." }, { status: 400 })
    }

    const sip = getSipClient()
    await sip.deleteSipDispatchRule(id)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unknown error" },
      { status: 500 },
    )
  }
}

export const GET = withApiLogging("api.dispatch-rules.list", handleGET)
export const POST = withApiLogging("api.dispatch-rules.create", handlePOST)
export const DELETE = withApiLogging("api.dispatch-rules.delete", handleDELETE)
