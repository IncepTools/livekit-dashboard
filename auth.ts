import NextAuth from "next-auth"
import Google from "next-auth/providers/google"
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id"
import { findAgentByEmail, upsertAgentFromOAuth } from "@/lib/auth-agent"
import {
  authRequiresSecret,
  configuredProviders,
  extractTenant,
  isAuthEnabled,
  tenantAllowed,
} from "@/lib/auth-policy"
import { env } from "@/env.mjs"

const providers = configuredProviders().map((provider) => {
  if (provider === "google") return Google
  return MicrosoftEntraID({
    clientId: env.AUTH_MICROSOFT_ENTRA_ID_ID,
    clientSecret: env.AUTH_MICROSOFT_ENTRA_ID_SECRET,
    issuer: env.AUTH_MICROSOFT_ENTRA_ID_ISSUER,
  })
})

export const authEnabled = isAuthEnabled()

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  pages: { signIn: "/login", error: "/login" },
  session: { strategy: "jwt" },
  trustHost: true,
  callbacks: {
    async signIn({ user, account, profile }) {
      if (!authEnabled) return true
      if (authRequiresSecret()) return "/login?error=config"
      if (!account) return false

      const tenant = extractTenant(account, profile, user)
      if (!tenantAllowed(tenant, user.email)) {
        return "/login?error=tenant"
      }

      const agent = await upsertAgentFromOAuth({ user, account, profile })
      if (agent.status === "suspended") return "/login?error=suspended"
      if (agent.status !== "approved") return "/login?error=pending"
      return true
    },
    async jwt({ token, user, account, profile }) {
      if (!authEnabled) return token
      const agent = account && user
        ? await upsertAgentFromOAuth({ user, account, profile })
        : await findAgentByEmail(token.email)
      if (agent) token.agent = agent
      return token
    },
    async session({ session, token }) {
      if (token.agent) {
        session.user = {
          ...session.user,
          id: token.agent.id,
          email: token.agent.email,
          name: token.agent.name,
          image: token.agent.image,
          role: token.agent.role,
          status: token.agent.status,
          tenantId: token.agent.tenantId,
          liveKitIdentity: token.agent.liveKitIdentity,
        }
      }
      return session
    },
  },
})
