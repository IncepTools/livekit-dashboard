import { NextResponse } from "next/server"
import { isLiveKitConfigured, getSipClient } from "@/lib/livekit-server"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

// SIPTransport enum values (livekit.SIPTransport) — kept inline to avoid
// depending on the transitive @livekit/protocol package directly.
const TRANSPORT_AUTO = 0
const TRANSPORT_UDP = 1
const TRANSPORT_TCP = 2
const TRANSPORT_TLS = 3

// Protobuf Timestamp -> ISO string
function tsToIso(ts?: { seconds: bigint; nanos: number }): string | null {
  if (!ts) return null
  return new Date(Number(ts.seconds) * 1000 + Math.floor(ts.nanos / 1e6)).toISOString()
}

const TRANSPORT_LABEL: Record<number, string> = {
  [TRANSPORT_AUTO]: "auto",
  [TRANSPORT_UDP]: "udp",
  [TRANSPORT_TCP]: "tcp",
  [TRANSPORT_TLS]: "tls",
}

const TRANSPORT_FROM_LABEL: Record<string, number> = {
  auto: TRANSPORT_AUTO,
  udp: TRANSPORT_UDP,
  tcp: TRANSPORT_TCP,
  tls: TRANSPORT_TLS,
}

function mapInbound(t: any) {
  return {
    id: t.sipTrunkId,
    kind: "inbound" as const,
    name: t.name,
    metadata: t.metadata,
    numbers: t.numbers ?? [],
    allowedAddresses: t.allowedAddresses ?? [],
    allowedNumbers: t.allowedNumbers ?? [],
    authUsername: t.authUsername || "",
    krispEnabled: Boolean(t.krispEnabled),
    createdAt: tsToIso(t.createdAt),
  }
}

function mapOutbound(t: any) {
  return {
    id: t.sipTrunkId,
    kind: "outbound" as const,
    name: t.name,
    metadata: t.metadata,
    address: t.address,
    transport: TRANSPORT_LABEL[t.transport] ?? "auto",
    destinationCountry: t.destinationCountry || "",
    numbers: t.numbers ?? [],
    authUsername: t.authUsername || "",
    createdAt: tsToIso(t.createdAt),
  }
}

async function handleGET(_req: Request) {
  if (!isLiveKitConfigured()) {
    return NextResponse.json({ error: "LiveKit is not configured." }, { status: 400 })
  }

  try {
    const sip = getSipClient()
    const [inbound, outbound] = await Promise.all([
      sip.listSipInboundTrunk(),
      sip.listSipOutboundTrunk(),
    ])
    return NextResponse.json({
      inbound: inbound.map(mapInbound),
      outbound: outbound.map(mapOutbound),
    })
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
    const { kind, name } = body

    if (!kind || !name) {
      return NextResponse.json({ error: "kind and name are required." }, { status: 400 })
    }

    const sip = getSipClient()
    const numbers: string[] = Array.isArray(body.numbers)
      ? body.numbers.map((n: string) => n.trim()).filter(Boolean)
      : []

    if (kind === "inbound") {
      const trunk = await sip.createSipInboundTrunk(name, numbers, {
        metadata: body.metadata || undefined,
        allowedAddresses: body.allowedAddresses?.length ? body.allowedAddresses : undefined,
        allowedNumbers: body.allowedNumbers?.length ? body.allowedNumbers : undefined,
        authUsername: body.authUsername || undefined,
        authPassword: body.authPassword || undefined,
        krispEnabled: body.krispEnabled ?? undefined,
      })
      return NextResponse.json({ trunk: mapInbound(trunk) })
    }

    if (kind === "outbound") {
      if (!body.address) {
        return NextResponse.json({ error: "address is required for outbound trunks." }, { status: 400 })
      }
      const trunk = await sip.createSipOutboundTrunk(name, body.address, numbers, {
        transport: TRANSPORT_FROM_LABEL[body.transport ?? "auto"] ?? TRANSPORT_AUTO,
        metadata: body.metadata || undefined,
        destinationCountry: body.destinationCountry || undefined,
        authUsername: body.authUsername || undefined,
        authPassword: body.authPassword || undefined,
      })
      return NextResponse.json({ trunk: mapOutbound(trunk) })
    }

    return NextResponse.json({ error: `Unknown trunk kind: ${kind}` }, { status: 400 })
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
      return NextResponse.json({ error: "Trunk id is required." }, { status: 400 })
    }

    const sip = getSipClient()
    await sip.deleteSipTrunk(id)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unknown error" },
      { status: 500 },
    )
  }
}

export const GET = withApiLogging("api.trunks.list", handleGET)
export const POST = withApiLogging("api.trunks.create", handlePOST)
export const DELETE = withApiLogging("api.trunks.delete", handleDELETE)
