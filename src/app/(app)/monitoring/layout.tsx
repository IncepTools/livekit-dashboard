"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { PageHeader } from "@/components/ui/page-header"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { MONITORING_TABS } from "./monitoring.constants"

export default function MonitoringLayout({ children }: { children: React.ReactNode }) {
  const { t } = useI18n()
  const pathname = usePathname()

  return (
    <div className="space-y-6">
      <PageHeader title={t("monitoring.header.title")} description={t("monitoring.header.description")} />

      <nav className="inline-flex flex-wrap gap-1 rounded-xl bg-muted p-1 ring-1 ring-border">
        {MONITORING_TABS.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(tab.href + "/")
          const Icon = tab.icon
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition",
                active ? "bg-background text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className={cn("size-4", active && "text-primary")} />
              {t(tab.labelKey)}
            </Link>
          )
        })}
      </nav>

      {children}
    </div>
  )
}
