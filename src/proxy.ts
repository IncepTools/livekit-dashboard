import { NextResponse, type NextRequest } from "next/server"
import { getToken } from "next-auth/jwt"
import { env } from "@/env.mjs"

function authConfigured(): boolean {
  if (env.AUTH_ENABLED === false) return false
  return Boolean(
    (env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET) ||
    (env.AUTH_MICROSOFT_ENTRA_ID_ID && env.AUTH_MICROSOFT_ENTRA_ID_SECRET),
  )
}

function publicPath(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/webhooks/livekit") ||
    pathname.startsWith("/api/webhooks/livekit-sip") ||
    pathname.startsWith("/api/cron") ||
    pathname.startsWith("/api/agent/")
  )
}

function unauthorized(req: NextRequest, reason: string) {
  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthenticated", reason }, { status: 401 })
  }
  const url = req.nextUrl.clone()
  url.pathname = "/login"
  url.searchParams.set("error", reason)
  url.searchParams.set("callbackUrl", req.nextUrl.pathname + req.nextUrl.search)
  return NextResponse.redirect(url)
}

export async function proxy(req: NextRequest) {
  if (!authConfigured() || publicPath(req.nextUrl.pathname)) return NextResponse.next()

  if (env.NODE_ENV === "production" && !env.AUTH_SECRET) {
    return unauthorized(req, "config")
  }

  const token = await getToken({ req, secret: env.AUTH_SECRET })
  const agent = token?.agent
  if (!agent) return unauthorized(req, "session")
  if (agent.status !== "approved") return unauthorized(req, agent.status)

  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
}
