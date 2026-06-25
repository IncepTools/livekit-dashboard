"use client"

import { Headphones } from "lucide-react"

import { useI18n } from "@/lib/i18n"

export function JoinEmptyState() {
  const { t } = useI18n()

  return (
    <div className="grid min-h-[420px] place-items-center rounded-xl border border-dashed border-border bg-card/60 p-8 text-center">
      <div>
        <div className="mx-auto grid size-12 place-items-center rounded-xl bg-accent ring-1 ring-border">
          <Headphones className="size-5 text-muted-foreground" />
        </div>
        <h2 className="mt-3 text-base font-semibold">{t("join.empty.title")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("join.empty.description")}</p>
      </div>
    </div>
  )
}
