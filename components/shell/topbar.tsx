"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { signOut, useSession } from "next-auth/react"
import { Bell, Command, Search, LogOut, User2, Languages, ServerCog, Menu } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription } from "@/components/ui/sheet"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Kbd } from "@/components/ui/kbd"
import { cn } from "@/lib/utils"
import { localeOptions, useI18n } from "@/lib/i18n"
import { LayoutDashboard, Radio, KeyRound, Activity, ScrollText, Settings, PhoneOutgoing, Headset, Contact, PhoneCall, Users } from "lucide-react"

const items = [
  { href: "/dashboard", icon: LayoutDashboard, key: "nav.dashboard" },
  { href: "/dialer", icon: PhoneOutgoing, key: "nav.dialer" },
  { href: "/calls", icon: Headset, key: "nav.calls" },
  { href: "/customers", icon: Contact, key: "nav.customers" },
  { href: "/trunks", icon: PhoneCall, key: "nav.trunks" },
  { href: "/rooms", icon: Radio, key: "nav.rooms" },
  { href: "/users", icon: Users, key: "nav.users" },
  { href: "/tokens", icon: KeyRound, key: "nav.tokens" },
  { href: "/monitoring", icon: Activity, key: "nav.monitoring" },
  { href: "/logs", icon: ScrollText, key: "nav.logs" },
  { href: "/settings", icon: Settings, key: "nav.settings" },
] as const

export function Topbar({ onCommandPalette }: { onCommandPalette?: () => void }) {
  const { t, locale, setLocale } = useI18n()
  const pathname = usePathname()
  const { data: session } = useSession()
  const name = session?.user?.name || t("account.operator")
  const email = session?.user?.email || "admin@livekit.local"
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "OP"

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-border bg-background/70 backdrop-blur-xl">
      <div className="h-full flex items-center gap-2 px-4 lg:px-6">
        {/* Mobile menu */}
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="lg:hidden" aria-label={t("shell.openMenu")}>
              <Menu className="size-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="p-0 w-72">
            <SheetTitle className="sr-only">{t("shell.navigation")}</SheetTitle>
            <SheetDescription className="sr-only">{t("shell.primaryNavigation")}</SheetDescription>
            <div className="flex items-center gap-2 px-5 h-16 border-b border-border">
              <div className="size-8 rounded-xl bg-primary/15 grid place-items-center ring-1 ring-primary/30">
                <ServerCog className="size-4 text-primary" />
              </div>
              <div className="leading-tight">
                <div className="text-sm font-semibold">{t("app.name")}</div>
                <div className="text-[11px] text-muted-foreground">{t("app.tagline")}</div>
              </div>
            </div>
            <nav className="p-3 space-y-1">
              {items.map((it) => {
                const active = pathname === it.href || pathname.startsWith(it.href + "/")
                const Icon = it.icon
                return (
                  <Link
                    key={it.href}
                    href={it.href}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm",
                      "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent",
                      active && "bg-sidebar-accent text-foreground ring-1 ring-border",
                    )}
                  >
                    <Icon className={cn("size-4", active && "text-primary")} />
                    {t(it.key)}
                  </Link>
                )
              })}
            </nav>
          </SheetContent>
        </Sheet>

        {/* Search / command palette */}
        <button
          type="button"
          onClick={onCommandPalette}
          className={cn(
            "group hidden md:flex items-center gap-2 h-9 px-3 rounded-xl",
            "bg-card/60 ring-1 ring-border hover:ring-ring/40 transition w-full max-w-md",
          )}
        >
          <Search className="size-4 text-muted-foreground" />
          <span className="text-sm text-muted-foreground">{t("common.search")}</span>
          <span className="ms-auto flex items-center gap-1">
            <Kbd>⌘</Kbd>
            <Kbd>K</Kbd>
          </span>
        </button>

        <div className="md:hidden flex-1">
          <Input placeholder={t("common.search")} className="h-9" />
        </div>

        <div className="ms-auto flex items-center gap-1.5">
          {/* Language switcher */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={t("shell.changeLanguage")}>
                <Languages className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>{t("common.language")}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {localeOptions.map((option) => (
                <DropdownMenuItem
                  key={option.code}
                  onClick={() => setLocale(option.code)}
                  className={cn(locale === option.code && "bg-accent")}
                >
                  <span className="me-2 w-7 shrink-0 text-xs font-semibold text-muted-foreground">
                    {option.shortLabel}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate">{option.nativeName}</span>
                    <span className="truncate text-[11px] text-muted-foreground">{option.label}</span>
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button variant="ghost" size="icon" aria-label={t("shell.notifications")} className="relative">
            <Bell className="size-4" />
            <span className="absolute top-1.5 end-1.5 size-1.5 rounded-full bg-destructive" />
          </Button>

          <Button variant="ghost" size="icon" onClick={onCommandPalette} aria-label={t("shell.commandPalette")}>
            <Command className="size-4" />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-9 px-2 gap-2">
                <Avatar className="size-7">
                  <AvatarFallback className="bg-primary/15 text-primary text-xs font-semibold">{initials}</AvatarFallback>
                </Avatar>
                <div className="hidden md:flex flex-col items-start leading-tight">
                  <span className="text-xs font-medium">{name}</span>
                  <span className="text-[10px] text-muted-foreground">{email}</span>
                </div>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>{t("nav.account")}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem>
                <User2 className="size-4 me-2" /> {t("account.profile")}
              </DropdownMenuItem>
              <DropdownMenuItem>
                <Settings className="size-4 me-2" /> {t("nav.settings")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => signOut({ callbackUrl: "/login" })} className="text-destructive focus:text-destructive">
                <LogOut className="size-4 me-2" /> {t("common.logout")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  )
}
