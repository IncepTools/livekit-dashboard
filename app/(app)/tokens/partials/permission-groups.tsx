"use client"

import { ChevronDown } from "lucide-react"
import { Label } from "@/components/ui/label"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { PUBLISH_SOURCES } from "../tokens.constants"
import type { Grants } from "../tokens.types"
import { ToggleRow } from "./toggle-row"

interface PermissionGroupsProps {
  grants: Grants
  setGrant: <K extends keyof Grants>(key: K, value: Grants[K]) => void
  toggleSource: (source: string, on: boolean) => void
  showAdvanced: boolean
  onToggleAdvanced: () => void
}

export function PermissionGroups({ grants, setGrant, toggleSource, showAdvanced, onToggleAdvanced }: PermissionGroupsProps) {
  const { t } = useI18n()
  return (
    <div className="space-y-3 pt-2 border-t border-border">
      <Label>{t("tokens.permissions")}</Label>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <ToggleRow label={t("tokens.canPublish")} checked={grants.canPublish} onChange={(v) => setGrant("canPublish", v)} />
        <ToggleRow label={t("tokens.canSubscribe")} checked={grants.canSubscribe} onChange={(v) => setGrant("canSubscribe", v)} />
        <ToggleRow label={t("tokens.canPublishData")} checked={grants.canPublishData} onChange={(v) => setGrant("canPublishData", v)} />
        <ToggleRow label={t("tokens.recorder")} checked={grants.roomRecord} onChange={(v) => setGrant("roomRecord", v)} />
      </div>

      <button type="button" onClick={onToggleAdvanced} className="text-sm font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
        <ChevronDown className={cn("size-3.5 transition", showAdvanced && "rotate-180")} />
        {t("tokens.advancedPermissions")}
      </button>

      {showAdvanced && (
        <div className="space-y-4 pt-3 border-t border-border">
          <div>
            <div className="text-xs font-semibold mb-2">{t("tokens.publishSources")}</div>
            <div className="flex flex-wrap gap-2">
              {PUBLISH_SOURCES.map((source) => {
                const on = grants.canPublishSources.includes(source)
                return (
                  <button key={source} type="button" onClick={() => toggleSource(source, !on)}
                    className={cn("rounded-lg px-2.5 py-1 text-xs ring-1 transition", on ? "bg-primary/10 ring-primary text-foreground" : "bg-accent/30 ring-border text-muted-foreground")}>
                    {source}
                  </button>
                )
              })}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold mb-2">{t("tokens.roomPermissions")}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <ToggleRow label={t("tokens.roomCreate")} checked={grants.roomCreate} onChange={(v) => setGrant("roomCreate", v)} small />
              <ToggleRow label={t("tokens.roomList")} checked={grants.roomList} onChange={(v) => setGrant("roomList", v)} small />
              <ToggleRow label={t("tokens.roomAdmin")} checked={grants.roomAdmin} onChange={(v) => setGrant("roomAdmin", v)} small />
              <ToggleRow label={t("tokens.hidden")} checked={grants.hidden} onChange={(v) => setGrant("hidden", v)} small />
              <ToggleRow label={t("tokens.updateOwnMetadata")} checked={grants.canUpdateOwnMetadata} onChange={(v) => setGrant("canUpdateOwnMetadata", v)} small />
              <ToggleRow label={t("tokens.ingressAdmin")} checked={grants.ingressAdmin} onChange={(v) => setGrant("ingressAdmin", v)} small />
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold mb-2">{t("tokens.sipPermissions")}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <ToggleRow label={t("tokens.sipCall")} checked={grants.sipCall} onChange={(v) => setGrant("sipCall", v)} small />
              <ToggleRow label={t("tokens.sipAdmin")} checked={grants.sipAdmin} onChange={(v) => setGrant("sipAdmin", v)} small />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
