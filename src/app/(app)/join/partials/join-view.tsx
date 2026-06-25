"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"

import { LiveKitCallSession } from "@/components/shared/livekit-call-session"
import { PageHeader } from "@/components/ui/page-header"
import { useI18n } from "@/lib/i18n"

import { generateIdentity } from "../join.utils"
import type { ActiveJoinSession } from "../join.types"
import { JoinEmptyState } from "./join-empty-state"
import { JoinSetupForm } from "./join-setup-form"

export function JoinView() {
  const { t } = useI18n()
  const [roomName, setRoomName] = useState("")
  const [identity, setIdentity] = useState("")
  const [enableMic, setEnableMic] = useState(true)
  const [enableCam, setEnableCam] = useState(false)
  const [activeSession, setActiveSession] = useState<ActiveJoinSession | null>(null)

  useEffect(() => {
    const url = new URL(window.location.href)
    const room = url.searchParams.get("room")
    const id = url.searchParams.get("identity")
    const mic = url.searchParams.get("mic")
    const video = url.searchParams.get("video")

    if (room) setRoomName(room)
    if (id) setIdentity(id)
    else setIdentity(generateIdentity())
    if (mic === "0") setEnableMic(false)
    if (mic === "1") setEnableMic(true)
    if (video === "0") setEnableCam(false)
    if (video === "1") setEnableCam(true)
  }, [])

  function joinRoom() {
    const room = roomName.trim()
    const id = identity.trim()
    if (!room) return toast.error(t("join.toast.roomRequired"))
    if (!id) return toast.error(t("join.toast.identityRequired"))

    setActiveSession((current) => ({
      roomName: room,
      identity: id,
      mic: enableMic,
      camera: enableCam,
      key: (current?.key || 0) + 1,
    }))
  }

  function clearSession() {
    setActiveSession(null)
  }

  return (
    <div className="space-y-5">
      <PageHeader title={t("join.header.title")} description={t("join.header.description")} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <JoinSetupForm
          roomName={roomName}
          identity={identity}
          enableMic={enableMic}
          enableCam={enableCam}
          hasActiveSession={Boolean(activeSession)}
          onRoomNameChange={setRoomName}
          onIdentityChange={setIdentity}
          onMicChange={setEnableMic}
          onCamChange={setEnableCam}
          onJoin={joinRoom}
          onClear={clearSession}
        />

        {activeSession ? (
          <LiveKitCallSession
            roomName={activeSession.roomName}
            identity={activeSession.identity}
            displayName={activeSession.identity}
            connectKey={activeSession.key}
            initialMicEnabled={activeSession.mic}
            initialCameraEnabled={activeSession.camera}
            allowCamera
            showVideo
            title={activeSession.roomName}
            subtitle={activeSession.identity}
            statusLabel={t("join.session.statusLabel")}
          />
        ) : (
          <JoinEmptyState />
        )}
      </div>
    </div>
  )
}
