import { AppShell } from "@/components/shell/app-shell"
import { auth, authEnabled } from "@/auth"
import { redirect } from "next/navigation"

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  if (authEnabled) {
    const session = await auth()
    if (!session?.user?.id) redirect("/login")
    if (session.user.status !== "approved") redirect(`/login?error=${session.user.status}`)
  }
  return <AppShell>{children}</AppShell>
}
