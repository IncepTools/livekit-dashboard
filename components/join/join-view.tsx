"use client"

import { useEffect, useState } from "react"
import { Headphones, LogIn, RotateCcw } from "lucide-react"
import { toast } from "sonner"

import { LiveKitCallSession } from "@/components/calls/livekit-call-session"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PageHeader } from "@/components/ui/page-header"
import { Switch } from "@/components/ui/switch"

interface ActiveJoinSession {
  roomName: string
  identity: string
  mic: boolean
  camera: boolean
  key: number
}

export function JoinView() {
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
    else setIdentity(`agent_${Math.random().toString(36).slice(2, 8)}`)
    if (mic === "0") setEnableMic(false)
    if (mic === "1") setEnableMic(true)
    if (video === "0") setEnableCam(false)
    if (video === "1") setEnableCam(true)
  }, [])

  function joinRoom() {
    const room = roomName.trim()
    const id = identity.trim()
    if (!room) return toast.error("Room is required")
    if (!id) return toast.error("Identity is required")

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
      <PageHeader
        title="Join Room"
        description="Connect an agent to a LiveKit call room with the same call controls used by the dialer."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="rounded-xl bg-card p-5 ring-1 ring-border">
          <div className="mb-4 flex items-center gap-2">
            <div className="grid size-9 place-items-center rounded-lg bg-primary/10 ring-1 ring-primary/20">
              <Headphones className="size-4 text-primary" />
            </div>
            <div>
              <div className="text-sm font-semibold">Agent setup</div>
              <div className="text-xs text-muted-foreground">Room, identity, media</div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="join-room">Room</Label>
              <Input
                id="join-room"
                value={roomName}
                onChange={(event) => setRoomName(event.target.value)}
                placeholder="support-line"
                onKeyDown={(event) => {
                  if (event.key === "Enter") joinRoom()
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="join-identity">Identity</Label>
              <Input
                id="join-identity"
                value={identity}
                onChange={(event) => setIdentity(event.target.value)}
                placeholder="agent_1234"
                onKeyDown={(event) => {
                  if (event.key === "Enter") joinRoom()
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label htmlFor="join-mic" className="flex items-center justify-between rounded-lg bg-accent/35 px-3 py-2 ring-1 ring-border">
                <span className="text-sm font-medium">Mic</span>
                <Switch id="join-mic" checked={enableMic} onCheckedChange={setEnableMic} />
              </label>
              <label htmlFor="join-camera" className="flex items-center justify-between rounded-lg bg-accent/35 px-3 py-2 ring-1 ring-border">
                <span className="text-sm font-medium">Camera</span>
                <Switch id="join-camera" checked={enableCam} onCheckedChange={setEnableCam} />
              </label>
            </div>
            <div className="flex gap-2">
              <Button onClick={joinRoom} className="flex-1">
                <LogIn className="size-4" />
                {activeSession ? "Reconnect" : "Join"}
              </Button>
              {activeSession && (
                <Button type="button" variant="outline" size="icon" onClick={clearSession} title="Reset" aria-label="Reset">
                  <RotateCcw className="size-4" />
                </Button>
              )}
            </div>
          </div>
        </div>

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
            statusLabel="joined"
          />
        ) : (
          <div className="grid min-h-[420px] place-items-center rounded-xl border border-dashed border-border bg-card/60 p-8 text-center">
            <div>
              <div className="mx-auto grid size-12 place-items-center rounded-xl bg-accent ring-1 ring-border">
                <Headphones className="size-5 text-muted-foreground" />
              </div>
              <h2 className="mt-3 text-base font-semibold">No active room</h2>
              <p className="mt-1 text-sm text-muted-foreground">Enter a room and join when ready.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
