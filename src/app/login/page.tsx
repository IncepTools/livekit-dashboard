"use client"

import { Suspense, useEffect, useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { getProviders, signIn, useSession } from "next-auth/react"
import { ServerCog, ArrowRight, Loader2, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/lib/i18n"
import { toast } from "sonner"

type ProviderMap = NonNullable<Awaited<ReturnType<typeof getProviders>>>
type LoginProvider = ProviderMap[keyof ProviderMap]

function LoginContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { t } = useI18n()
  const { data: session, status } = useSession()
  const [providers, setProviders] = useState<LoginProvider[]>([])
  const [loadingProvider, setLoadingProvider] = useState<string | null>(null)

  const error = searchParams.get("error")
  const errorMessage = useMemo(() => {
    if (!error) return null
    const known = ["pending", "tenant", "suspended", "config"]
    return t(`auth.error.${known.includes(error) ? error : "config"}`)
  }, [error, t])
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard"
  const sortedProviders = useMemo(() => [...providers].sort((a, b) => a.name.localeCompare(b.name)), [providers])

  useEffect(() => {
    getProviders()
      .then((result) => setProviders(Object.values(result || {})))
      .catch(() => setProviders([]))
  }, [])

  useEffect(() => {
    if (status === "authenticated" && session.user?.status === "approved") router.replace(callbackUrl)
  }, [callbackUrl, router, session, status])

  useEffect(() => {
    if (error === "pending") toast.warning(t("auth.error.pending"))
    if (error === "tenant") toast.error(t("auth.error.tenant"))
    if (error === "suspended") toast.error(t("auth.error.suspended"))
    if (error === "config") toast.error(t("auth.error.config"))
  }, [error, t])

  function providerLabel(provider: LoginProvider) {
    if (provider.id === "google") return t("auth.provider.google")
    if (provider.id === "microsoft-entra-id") return t("auth.provider.microsoft")
    return provider.name
  }

  async function startSignIn(provider: LoginProvider) {
    setLoadingProvider(provider.id)
    await signIn(provider.id, { callbackUrl })
    setLoadingProvider(null)
  }

  function continueWithoutAuth() {
    toast.success(t("auth.toast.demo"))
    router.push("/dashboard")
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background">
      {/* Visual side */}
      <div className="hidden lg:flex relative overflow-hidden bg-sidebar border-r border-border">
        <div className="absolute inset-0 grid-bg opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-transparent" />
        <div className="relative z-10 flex flex-col justify-between p-10 w-full">
          <div className="flex items-center gap-2">
            <div className="size-9 rounded-xl bg-primary/15 grid place-items-center ring-1 ring-primary/30">
              <ServerCog className="size-5 text-primary" />
            </div>
            <div>
              <div className="text-sm font-semibold">{t("app.name")}</div>
              <div className="text-[11px] text-muted-foreground">{t("app.tagline")}</div>
            </div>
          </div>

          <div className="space-y-4 max-w-md">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-medium text-success bg-success/10 ring-1 ring-success/20 px-2 py-0.5 rounded-full">
              <span className="size-1.5 rounded-full bg-success animate-pulse-dot" />
              {t("auth.hero.status")}
            </div>
            <h2 className="text-3xl font-semibold tracking-tight text-balance">
              {t("auth.hero.titleBefore")} <span className="text-primary">{t("auth.hero.titleAccent")}</span> {t("auth.hero.titleAfter")}
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {t("auth.hero.description")}
            </p>

            <div className="grid grid-cols-3 gap-3 pt-4">
              {[
                { v: "12d 4h", l: t("auth.hero.metric.uptime") },
                { v: "487", l: t("auth.hero.metric.livePeers") },
                { v: "3", l: t("auth.hero.metric.nodes") },
              ].map((s) => (
                <div key={s.l} className="rounded-xl bg-card/60 ring-1 ring-border p-3">
                  <div className="text-lg font-semibold tabular-nums">{s.v}</div>
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wider">{s.l}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="text-[11px] text-muted-foreground font-mono">
            v1.7.2 • build a1f9c2 • © {new Date().getFullYear()}
          </div>
        </div>
      </div>

      {/* Form side */}
      <div className="flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-sm space-y-8">
          <div className="lg:hidden flex items-center gap-2">
            <div className="size-9 rounded-xl bg-primary/15 grid place-items-center ring-1 ring-primary/30">
              <ServerCog className="size-5 text-primary" />
            </div>
            <div className="text-sm font-semibold">{t("app.name")}</div>
          </div>

          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{t("auth.welcome")}</h1>
            <p className="text-sm text-muted-foreground mt-1">{t("auth.subtitle")}</p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
            >
              {errorMessage}
            </div>
          )}

          <div className="space-y-3">
            {sortedProviders.map((provider) => (
              <Button
                key={provider.id}
                type="button"
                className="w-full justify-between"
                size="lg"
                variant="outline"
                disabled={Boolean(loadingProvider)}
                onClick={() => startSignIn(provider)}
              >
                <span className="inline-flex items-center gap-2">
                  {loadingProvider === provider.id ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
                  {providerLabel(provider)}
                </span>
                <ArrowRight className="size-4" />
              </Button>
            ))}

            {providers.length === 0 && (
              <Button type="button" className="w-full" size="lg" onClick={continueWithoutAuth}>
                {t("auth.continue")} <ArrowRight className="size-4" />
              </Button>
            )}

            <p className="text-xs text-center text-muted-foreground">
              {providers.length > 0 ? t("auth.ssoNote") : t("auth.demo")}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  )
}
