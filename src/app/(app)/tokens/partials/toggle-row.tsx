"use client"

import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

export function ToggleRow({ label, checked, onChange, small }: { label: string; checked: boolean; onChange: (v: boolean) => void; small?: boolean }) {
  return (
    <label className={cn("flex items-center justify-between rounded-xl bg-accent/30 ring-1 ring-border cursor-pointer", small ? "px-3 py-2" : "px-3 py-2.5")}>
      <span className="text-sm">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  )
}
