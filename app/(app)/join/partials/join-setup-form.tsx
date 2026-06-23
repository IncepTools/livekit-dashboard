"use client"

import { Headphones, LogIn, RotateCcw } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { useI18n } from "@/lib/i18n"

interface JoinSetupFormProps {
  roomName: string
  identity: string
  enableMic: boolean
  enableCam: boolean
  hasActiveSession: boolean
  onRoomNameChange: (value: string) => void
  onIdentityChange: (value: string) => void
  onMicChange: (value: boolean) => void
  onCamChange: (value: boolean) => void
  onJoin: () => void
  onClear: () => void
}

export function JoinSetupForm({
  roomName,
  identity,
  enableMic,
  enableCam,
  hasActiveSession,
  onRoomNameChange,
  onIdentityChange,
  onMicChange,
  onCamChange,
  onJoin,
  onClear,
}: JoinSetupFormProps) {
  const { t } = useI18n()

  return (
    <div className="rounded-xl bg-card p-5 ring-1 ring-border">
      <div className="mb-4 flex items-center gap-2">
        <div className="grid size-9 place-items-center rounded-lg bg-primary/10 ring-1 ring-primary/20">
          <Headphones className="size-4 text-primary" />
        </div>
        <div>
          <div className="text-sm font-semibold">{t("join.setup.title")}</div>
          <div className="text-xs text-muted-foreground">{t("join.setup.subtitle")}</div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="join-room">{t("join.field.room")}</Label>
          <Input
            id="join-room"
            value={roomName}
            onChange={(event) => onRoomNameChange(event.target.value)}
            placeholder={t("join.field.roomPlaceholder")}
            onKeyDown={(event) => {
              if (event.key === "Enter") onJoin()
            }}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="join-identity">{t("join.field.identity")}</Label>
          <Input
            id="join-identity"
            value={identity}
            onChange={(event) => onIdentityChange(event.target.value)}
            placeholder={t("join.field.identityPlaceholder")}
            onKeyDown={(event) => {
              if (event.key === "Enter") onJoin()
            }}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label htmlFor="join-mic" className="flex items-center justify-between rounded-lg bg-accent/35 px-3 py-2 ring-1 ring-border">
            <span className="text-sm font-medium">{t("join.field.mic")}</span>
            <Switch id="join-mic" checked={enableMic} onCheckedChange={onMicChange} />
          </label>
          <label htmlFor="join-camera" className="flex items-center justify-between rounded-lg bg-accent/35 px-3 py-2 ring-1 ring-border">
            <span className="text-sm font-medium">{t("join.field.camera")}</span>
            <Switch id="join-camera" checked={enableCam} onCheckedChange={onCamChange} />
          </label>
        </div>
        <div className="flex gap-2">
          <Button onClick={onJoin} className="flex-1">
            <LogIn className="size-4" />
            {hasActiveSession ? t("join.action.reconnect") : t("join.action.join")}
          </Button>
          {hasActiveSession && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={onClear}
              title={t("join.action.reset")}
              aria-label={t("join.action.reset")}
            >
              <RotateCcw className="size-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
