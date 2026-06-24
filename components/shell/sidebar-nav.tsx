"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { LayoutDashboard, Radio, Users, PhoneCall, Activity, ScrollText, Settings, ServerCog, KeyRound, Headset, Contact, PhoneOutgoing, UserCog } from "lucide-react"
import { cn } from "@/lib/utils"
import { useI18n } from "@/lib/i18n"

// Two audiences: day-to-day business operation (agents, managers) and the
// technical/management surfaces used to run and debug the platform.
const groups = [
  {
    labelKey: "nav.group.business",
    items: [
      { href: "/dashboard", icon: LayoutDashboard, key: "nav.dashboard" },
      { href: "/dialer", icon: PhoneOutgoing, key: "nav.dialer" },
      { href: "/calls", icon: Headset, key: "nav.calls" },
      { href: "/customers", icon: Contact, key: "nav.customers" },
      { href: "/agents", icon: UserCog, key: "nav.agents" },
    ],
  },
  {
    labelKey: "nav.group.system",
    items: [
      { href: "/trunks", icon: PhoneCall, key: "nav.trunks" },
      { href: "/rooms", icon: Radio, key: "nav.rooms" },
      { href: "/users", icon: Users, key: "nav.users" },
      { href: "/tokens", icon: KeyRound, key: "nav.tokens" },
      { href: "/monitoring", icon: Activity, key: "nav.monitoring" },
      { href: "/logs", icon: ScrollText, key: "nav.logs" },
      { href: "/settings", icon: Settings, key: "nav.settings" },
    ],
  },
] as const

export function SidebarNav({ className }: { className?: string }) {
  const pathname = usePathname()
  const { t } = useI18n()

  return (
    <aside
      className={cn(
        "hidden lg:flex flex-col w-64 shrink-0 border-r border-border bg-sidebar/60 backdrop-blur-xl",
        className,
      )}
    >
      <div className="flex items-center gap-2 px-4 h-14 border-b border-border">
        <div className="size-8 rounded-xl bg-primary/15 grid place-items-center ring-1 ring-primary/30">
          <ServerCog className="size-4 text-primary" />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-semibold tracking-tight">{t("app.name")}</div>
          <div className="text-[11px] text-muted-foreground">{t("app.tagline")}</div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-5">
        {groups.map((group) => (
          <div key={group.labelKey} className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
              {t(group.labelKey)}
            </div>
            {group.items.map((it) => {
              const active = pathname === it.href || pathname.startsWith(it.href + "/")
              const Icon = it.icon
              return (
                <Link
                  key={it.href}
                  href={it.href}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-all",
                    "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent",
                    active && "bg-sidebar-accent text-foreground ring-1 ring-border",
                  )}
                >
                  <Icon className={cn("size-4", active && "text-primary")} />
                  <span className="font-medium">{t(it.key)}</span>
                  {active && <span className="ms-auto size-1.5 rounded-full bg-primary animate-pulse-dot" />}
                </Link>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-border">
        <div className="rounded-xl bg-card/60 ring-1 ring-border p-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="relative flex size-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-success opacity-60 animate-ping" />
              <span className="relative inline-flex size-2 rounded-full bg-success" />
            </span>
            <span>{t("shell.clusterHealthy")}</span>
          </div>
        </div>
      </div>
    </aside>
  )
}
