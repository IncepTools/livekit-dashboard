import type { DefaultSession } from "next-auth"
import type { AuthAgentSession } from "@/lib/auth-agent"

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & AuthAgentSession
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    agent?: AuthAgentSession
  }
}
