import type { Account, Profile, User } from "next-auth"
import type { AdapterUser } from "next-auth/adapters"
import { env } from "@/env.mjs"

type OAuthUser = User | AdapterUser

export type AuthProviderId = "google" | "microsoft-entra-id"

export interface AuthTenant {
  id: string | null
  name: string | null
}

export interface AgentAuthInput {
  user: OAuthUser
  account: Account
  profile?: Profile
}

export function configuredProviders(): AuthProviderId[] {
  const providers: AuthProviderId[] = []
  if (env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET) providers.push("google")
  if (env.AUTH_MICROSOFT_ENTRA_ID_ID && env.AUTH_MICROSOFT_ENTRA_ID_SECRET) {
    providers.push("microsoft-entra-id")
  }
  return providers
}

export function isAuthEnabled(): boolean {
  return env.AUTH_ENABLED ?? configuredProviders().length > 0
}

export function authRequiresSecret(): boolean {
  return isAuthEnabled() && env.NODE_ENV === "production" && !env.AUTH_SECRET
}

export function isTenantSystemActive(): boolean {
  return env.AUTH_ALLOWED_TENANTS.length > 0 || env.AUTH_REQUIRE_TENANT
}

export function tenantAutoApprove(): boolean {
  return env.AUTH_TENANT_AUTO_APPROVE
}

export function agentAutoApprove(): boolean {
  return env.AUTH_AGENT_AUTO_APPROVE
}

export function approvedEmails(): Set<string> {
  return new Set(env.AUTH_APPROVED_EMAILS.map((email) => email.toLowerCase()))
}

export function emailDomain(email: string | null | undefined): string | null {
  const domain = String(email || "").split("@")[1]?.trim().toLowerCase()
  return domain || null
}

export function extractTenant(account: Account, profile?: Profile, user?: OAuthUser): AuthTenant {
  const data = (profile || {}) as Record<string, unknown>
  const provider = account.provider
  if (provider === "google") {
    const domain = typeof data.hd === "string" ? data.hd.toLowerCase() : emailDomain(user?.email)
    return { id: domain, name: domain }
  }
  if (provider === "microsoft-entra-id") {
    const tid = typeof data.tid === "string" ? data.tid : typeof data.tenantId === "string" ? data.tenantId : null
    return { id: tid, name: tid }
  }
  return { id: emailDomain(user?.email), name: null }
}

export function tenantAllowed(tenant: AuthTenant, email: string | null | undefined): boolean {
  const allowed = env.AUTH_ALLOWED_TENANTS.map((value) => value.toLowerCase())
  if (allowed.length === 0) return !env.AUTH_REQUIRE_TENANT || Boolean(tenant.id)
  const candidates = [tenant.id, tenant.name, emailDomain(email)]
    .filter((value): value is string => Boolean(value))
    .map((value) => value.toLowerCase())
  return candidates.some((candidate) => allowed.includes(candidate))
}

export function shouldApproveAgent(input: { email: string; tenantAllowed: boolean }): boolean {
  if (approvedEmails().has(input.email.toLowerCase())) return true
  if (isTenantSystemActive()) return input.tenantAllowed && tenantAutoApprove()
  return agentAutoApprove()
}

export function authFailureRedirect(reqUrl: string, reason: "tenant" | "pending" | "suspended" | "config"): string {
  const url = new URL("/login", reqUrl)
  url.searchParams.set("error", reason)
  return url.toString()
}
