"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  DisconnectReason,
  Room,
  RoomEvent,
  Track,
  setLogLevel,
  type LocalTrackPublication,
  type Participant,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
} from "livekit-client"
import {
  Mic,
  MicOff,
  PhoneOff,
  RotateCcw,
  UsersRound,
  Video,
  VideoOff,
  Wifi,
  WifiOff,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { prepareLiveKitSignalPath } from "@/lib/livekit-client-compat"
import { toWebsocketLiveKitUrl } from "@/lib/livekit-url"
import { useI18n } from "@/lib/i18n"

export type CallSessionStatus = "idle" | "connecting" | "connected" | "reconnecting" | "failed"

export interface CallSessionParticipant {
  sid: string
  identity: string
  name?: string
  isLocal: boolean
  audio: boolean
  video: boolean
  speaking: boolean
}

export interface CallSessionSnapshot {
  status: CallSessionStatus
  connected: boolean
  muted: boolean
  cameraEnabled: boolean
  duration: number
  participants: CallSessionParticipant[]
  error: string | null
}

interface TokenResponse {
  token?: string
  url?: string
  signalPath?: "v0" | "v1"
  identity?: string
  error?: string
}

interface LiveKitCallSessionProps {
  roomName: string
  identity: string
  displayName?: string
  enabled?: boolean
  connectKey?: string | number | null
  initialMicEnabled?: boolean
  initialCameraEnabled?: boolean
  allowCamera?: boolean
  showVideo?: boolean
  compact?: boolean
  variant?: "panel" | "embedded"
  title?: string
  subtitle?: string
  statusLabel?: string
  className?: string
  onSessionChange?: (snapshot: CallSessionSnapshot) => void
  onConnected?: () => void
  onDisconnected?: () => void
  // Fired when the server removed this participant or deleted the room — i.e.
  // the call was cut from the outside rather than left voluntarily.
  onRemoved?: () => void
  onHangup?: () => void
}

function formatDuration(total: number) {
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0
    ? `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
    : `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
}

function connectionLabelKey(status: CallSessionStatus) {
  if (status === "connected") return "livekitSession.status.audioLive"
  if (status === "connecting") return "livekitSession.status.joining"
  if (status === "reconnecting") return "livekitSession.status.reconnecting"
  if (status === "failed") return "livekitSession.status.connectionFailed"
  return "livekitSession.status.audioIdle"
}

function participantLabel(participant: CallSessionParticipant, unknownLabel: string) {
  return participant.name || participant.identity || unknownLabel
}

async function requestToken(roomName: string, identity: string, displayName: string | undefined, canPublish: boolean) {
  const res = await fetch("/api/tokens", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      identity,
      room: roomName,
      name: displayName || identity,
      canPublish,
      canSubscribe: true,
      canPublishData: true,
      ttlSeconds: 3600,
    }),
  })
  const data = (await res.json().catch(() => ({}))) as TokenResponse
  if (!res.ok) throw new Error(data.error || `Token request failed (${res.status})`)
  if (!data.token || !data.url) throw new Error("Missing LiveKit token or URL")
  return {
    token: data.token,
    url: data.url,
    signalPath: data.signalPath,
    identity: data.identity,
  }
}

export function LiveKitCallSession({
  roomName,
  identity,
  displayName,
  enabled = true,
  connectKey = null,
  initialMicEnabled = true,
  initialCameraEnabled = false,
  allowCamera = false,
  showVideo = false,
  compact = false,
  variant = "panel",
  title,
  subtitle,
  statusLabel,
  className,
  onSessionChange,
  onConnected,
  onDisconnected,
  onRemoved,
  onHangup,
}: LiveKitCallSessionProps) {
  const { t } = useI18n()
  const [status, setStatus] = useState<CallSessionStatus>("idle")
  const [error, setError] = useState<string | null>(null)
  const [muted, setMuted] = useState(!initialMicEnabled)
  const [cameraEnabled, setCameraEnabled] = useState(initialCameraEnabled && allowCamera)
  const [participants, setParticipants] = useState<CallSessionParticipant[]>([])
  const [duration, setDuration] = useState(0)

  const roomRef = useRef<Room | null>(null)
  const connectSeqRef = useRef(0)
  const manualDisconnectRef = useRef(false)
  const speakersRef = useRef<string[]>([])
  const onConnectedRef = useRef(onConnected)
  const onDisconnectedRef = useRef(onDisconnected)
  const onRemovedRef = useRef(onRemoved)
  const remoteAudioRef = useRef<HTMLDivElement | null>(null)
  const remoteVideoRef = useRef<HTMLDivElement | null>(null)
  const localVideoRef = useRef<HTMLVideoElement | null>(null)
  const remoteElementsRef = useRef<Map<string, HTMLMediaElement[]>>(new Map())

  const roomTitle = title || roomName || t("livekitSession.callRoom")
  const canUseCamera = allowCamera && showVideo

  useEffect(() => {
    onConnectedRef.current = onConnected
  }, [onConnected])

  useEffect(() => {
    onDisconnectedRef.current = onDisconnected
  }, [onDisconnected])

  useEffect(() => {
    onRemovedRef.current = onRemoved
  }, [onRemoved])

  const cleanupRemoteMedia = useCallback(() => {
    remoteElementsRef.current.forEach((elements) => {
      elements.forEach((element) => {
        element.srcObject = null
        element.remove()
      })
    })
    remoteElementsRef.current.clear()
    remoteAudioRef.current?.replaceChildren()
    remoteVideoRef.current?.replaceChildren()
  }, [])

  const cleanupLocalVideo = useCallback(() => {
    const video = localVideoRef.current
    if (!video) return
    video.srcObject = null
  }, [])

  const attachLocalCamera = useCallback((publication?: LocalTrackPublication | null) => {
    const video = localVideoRef.current
    const track = publication?.videoTrack
    if (!video || !track) return
    video.muted = true
    video.autoplay = true
    video.playsInline = true
    track.attach(video)
  }, [])

  const detachRemoteKey = useCallback((key: string) => {
    const elements = remoteElementsRef.current.get(key)
    if (!elements) return
    elements.forEach((element) => {
      element.srcObject = null
      element.remove()
    })
    remoteElementsRef.current.delete(key)
  }, [])

  const attachRemoteTrack = useCallback(
    (track: RemoteTrack, publication: RemoteTrackPublication, participant: RemoteParticipant) => {
      const key = `${participant.sid || participant.identity}:${publication.trackSid || publication.trackName}:${track.kind}`
      detachRemoteKey(key)

      if (track.kind === Track.Kind.Audio) {
        const element = track.attach() as HTMLAudioElement
        element.autoplay = true
        element.controls = false
        remoteAudioRef.current?.appendChild(element)
        remoteElementsRef.current.set(key, [element])
        return
      }

      if (track.kind === Track.Kind.Video && showVideo) {
        const element = track.attach() as HTMLVideoElement
        element.autoplay = true
        element.playsInline = true
        element.controls = false
        element.className = "aspect-video min-h-40 w-full rounded-lg bg-black object-cover ring-1 ring-border"
        remoteVideoRef.current?.appendChild(element)
        remoteElementsRef.current.set(key, [element])
      }
    },
    [detachRemoteKey, showVideo],
  )

  const detachRemoteTrack = useCallback((track: RemoteTrack, publication?: RemoteTrackPublication) => {
    if (publication) {
      const keySuffix = `${publication.trackSid || publication.trackName}:${track.kind}`
      Array.from(remoteElementsRef.current.keys())
        .filter((key) => key.endsWith(keySuffix))
        .forEach(detachRemoteKey)
    }

    track.detach().forEach((element) => {
      element.srcObject = null
      element.remove()
    })
  }, [detachRemoteKey])

  const rosterFromRoom = useCallback((room: Room, activeSpeakers: string[]) => {
    const toParticipant = (participant: Participant, isLocal: boolean): CallSessionParticipant => ({
      sid: participant.sid || participant.identity,
      identity: participant.identity,
      name: participant.name || undefined,
      isLocal,
      audio: participant.isMicrophoneEnabled,
      video: participant.isCameraEnabled,
      speaking: activeSpeakers.includes(participant.sid),
    })

    return [
      toParticipant(room.localParticipant, true),
      ...Array.from(room.remoteParticipants.values()).map((participant) => toParticipant(participant, false)),
    ]
  }, [])

  const refreshRoster = useCallback((room: Room, activeSpeakers = speakersRef.current) => {
    setParticipants(rosterFromRoom(room, activeSpeakers))
  }, [rosterFromRoom])

  const attachExistingRemoteTracks = useCallback(
    (room: Room) => {
      room.remoteParticipants.forEach((participant) => {
        participant.trackPublications.forEach((publication) => {
          if (publication.track && publication.isSubscribed) {
            attachRemoteTrack(publication.track, publication, participant)
          }
        })
      })
    },
    [attachRemoteTrack],
  )

  const disconnect = useCallback(async (notify = true) => {
    manualDisconnectRef.current = true
    const room = roomRef.current
    roomRef.current = null
    cleanupRemoteMedia()
    cleanupLocalVideo()

    try {
      await room?.localParticipant.setMicrophoneEnabled(false)
    } catch {
      // Best-effort browser media cleanup.
    }

    try {
      await room?.localParticipant.setCameraEnabled(false)
    } catch {
      // Best-effort browser media cleanup.
    }

    try {
      room?.removeAllListeners()
      await room?.disconnect()
    } catch {
      // Ignore disconnect failures during cleanup.
    }

    setStatus("idle")
    setError(null)
    setParticipants([])
    speakersRef.current = []
    setDuration(0)
    setMuted(!initialMicEnabled)
    setCameraEnabled(false)
    if (notify) onDisconnectedRef.current?.()
  }, [cleanupLocalVideo, cleanupRemoteMedia, initialMicEnabled])

  const connect = useCallback(async () => {
    const trimmedRoom = roomName.trim()
    const trimmedIdentity = identity.trim()
    if (!trimmedRoom || !trimmedIdentity) return

    const seq = connectSeqRef.current + 1
    connectSeqRef.current = seq
    await disconnect(false)
    manualDisconnectRef.current = false
    setStatus("connecting")
    setError(null)
    setDuration(0)

    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        throw new Error("Browser is offline")
      }

      const data = await requestToken(
        trimmedRoom,
        trimmedIdentity,
        displayName,
        initialMicEnabled || initialCameraEnabled,
      )
      if (connectSeqRef.current !== seq) return

      const wsUrl = toWebsocketLiveKitUrl(data.url)
      if (!wsUrl) throw new Error("LIVEKIT_CLIENT_URL is not set on the server")

      const room = new Room({ adaptiveStream: true, dynacast: true })
      await prepareLiveKitSignalPath(room, data.signalPath)

      const sync = () => refreshRoster(room)

      room
        .on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
          attachRemoteTrack(track, publication, participant)
          refreshRoster(room)
        })
        .on(RoomEvent.TrackUnsubscribed, (track, publication) => {
          detachRemoteTrack(track, publication)
          refreshRoster(room)
        })
        .on(RoomEvent.TrackPublished, sync)
        .on(RoomEvent.TrackUnpublished, sync)
        .on(RoomEvent.TrackMuted, sync)
        .on(RoomEvent.TrackUnmuted, sync)
        .on(RoomEvent.LocalTrackPublished, sync)
        .on(RoomEvent.LocalTrackUnpublished, sync)
        .on(RoomEvent.ParticipantConnected, sync)
        .on(RoomEvent.ParticipantDisconnected, sync)
        .on(RoomEvent.ParticipantNameChanged, sync)
        .on(RoomEvent.Reconnecting, () => setStatus("reconnecting"))
        .on(RoomEvent.SignalReconnecting, () => setStatus("reconnecting"))
        .on(RoomEvent.Reconnected, () => {
          setStatus("connected")
          refreshRoster(room)
          attachExistingRemoteTracks(room)
        })
        .on(RoomEvent.ActiveSpeakersChanged, (active) => {
          const activeSids = active.map((participant) => participant.sid)
          speakersRef.current = activeSids
          setParticipants(rosterFromRoom(room, activeSids))
        })
        .on(RoomEvent.Disconnected, (reason?: DisconnectReason) => {
          const removed = reason === DisconnectReason.PARTICIPANT_REMOVED || reason === DisconnectReason.ROOM_DELETED
          cleanupRemoteMedia()
          cleanupLocalVideo()
          setParticipants([])
          speakersRef.current = []
          setCameraEnabled(false)
          setMuted(!initialMicEnabled)
          setStatus(manualDisconnectRef.current ? "idle" : "failed")
          setError(manualDisconnectRef.current ? null : "Disconnected from LiveKit room")
          onDisconnectedRef.current?.()
          if (removed && !manualDisconnectRef.current) onRemovedRef.current?.()
        })

      roomRef.current = room
      await room.connect(wsUrl, data.token, { maxRetries: 3 })
      if (connectSeqRef.current !== seq) {
        await room.disconnect()
        return
      }

      if (initialMicEnabled) {
        try {
          await room.localParticipant.setMicrophoneEnabled(true)
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Could not enable microphone")
        }
      }

      if (initialCameraEnabled && allowCamera) {
        try {
          const publication = await room.localParticipant.setCameraEnabled(true)
          attachLocalCamera(publication)
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Could not enable camera")
        }
      }

      attachExistingRemoteTracks(room)
      setMuted(!room.localParticipant.isMicrophoneEnabled)
      setCameraEnabled(room.localParticipant.isCameraEnabled)
      setStatus("connected")
      refreshRoster(room)
      onConnectedRef.current?.()
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to join LiveKit room"
      cleanupRemoteMedia()
      cleanupLocalVideo()
      roomRef.current = null
      setParticipants([])
      speakersRef.current = []
      setStatus("failed")
      setError(message)
      toast.error(message)
    }
  }, [
    allowCamera,
    attachExistingRemoteTracks,
    attachLocalCamera,
    attachRemoteTrack,
    cleanupLocalVideo,
    cleanupRemoteMedia,
    detachRemoteTrack,
    disconnect,
    displayName,
    identity,
    initialCameraEnabled,
    initialMicEnabled,
    refreshRoster,
    roomName,
    rosterFromRoom,
  ])

  useEffect(() => {
    try {
      setLogLevel("error")
    } catch {
      // Ignore SDK logging setup in non-browser render paths.
    }
  }, [])

  useEffect(() => {
    if (!enabled || !roomName.trim() || !identity.trim()) {
      void disconnect(false)
      return
    }

    void connect()
    return () => {
      connectSeqRef.current += 1
      void disconnect(false)
    }
  }, [connect, connectKey, disconnect, enabled, identity, roomName])

  useEffect(() => {
    if (status !== "connected") return
    const timer = window.setInterval(() => setDuration((value) => value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [status])

  const snapshot = useMemo<CallSessionSnapshot>(() => ({
    status,
    connected: status === "connected",
    muted,
    cameraEnabled,
    duration,
    participants,
    error,
  }), [cameraEnabled, duration, error, muted, participants, status])

  useEffect(() => {
    onSessionChange?.(snapshot)
  }, [onSessionChange, snapshot])

  const toggleMute = useCallback(async () => {
    const room = roomRef.current
    if (!room || status !== "connected") return
    const nextMuted = !muted
    try {
      await room.localParticipant.setMicrophoneEnabled(!nextMuted)
      setMuted(nextMuted)
      refreshRoster(room)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not toggle microphone")
    }
  }, [muted, refreshRoster, status])

  const toggleCamera = useCallback(async () => {
    const room = roomRef.current
    if (!room || status !== "connected" || !canUseCamera) return
    const nextEnabled = !cameraEnabled
    try {
      const publication = await room.localParticipant.setCameraEnabled(nextEnabled)
      if (nextEnabled) attachLocalCamera(publication)
      else cleanupLocalVideo()
      setCameraEnabled(nextEnabled)
      refreshRoster(room)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not toggle camera")
    }
  }, [attachLocalCamera, cameraEnabled, canUseCamera, cleanupLocalVideo, refreshRoster, status])

  const leaveOrHangup = useCallback(async () => {
    if (onHangup) {
      onHangup()
      return
    }
    await disconnect()
  }, [disconnect, onHangup])

  const retry = useCallback(() => {
    void connect()
  }, [connect])

  const statusTone = status === "connected"
    ? "text-success"
    : status === "failed"
      ? "text-destructive"
      : "text-muted-foreground"

  return (
    <section
      className={cn(
        variant === "panel" && "rounded-xl bg-card ring-1 ring-border overflow-hidden",
        variant === "embedded" && "space-y-4",
        className,
      )}
    >
      <div className={cn("flex flex-wrap items-start justify-between gap-3", variant === "panel" && "border-b border-border p-4")}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className={cn("font-semibold tracking-tight truncate", compact ? "text-base" : "text-lg")}>{roomTitle}</h2>
            {statusLabel && <Badge variant="outline" className="capitalize">{statusLabel}</Badge>}
          </div>
          {subtitle && <p className="mt-1 text-xs text-muted-foreground truncate">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className={cn("inline-flex items-center gap-1 font-medium", statusTone)}>
            {status === "connected" ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
            {t(connectionLabelKey(status))}
          </span>
          <span className="tabular-nums text-muted-foreground">{formatDuration(duration)}</span>
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <UsersRound className="size-3.5" />
            {participants.length}
          </span>
        </div>
      </div>

      <div className={cn("space-y-4", variant === "panel" && "p-4")}>
        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        )}

        {showVideo && (
          <div className={cn("grid gap-3", compact ? "grid-cols-1" : "grid-cols-1 xl:grid-cols-[260px_minmax(0,1fr)]")}>
            <div className="space-y-2">
              <div className="text-xs font-medium text-muted-foreground">{t("livekitSession.agentPreview")}</div>
              <div className="aspect-video overflow-hidden rounded-lg bg-black ring-1 ring-border">
                {cameraEnabled ? (
                  <video ref={localVideoRef} className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full place-items-center text-xs text-muted-foreground">{t("livekitSession.cameraOff")}</div>
                )}
              </div>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-medium text-muted-foreground">{t("livekitSession.remoteVideo")}</div>
              <div ref={remoteVideoRef} className="grid min-h-40 grid-cols-1 gap-2 md:grid-cols-2" />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            type="button"
            variant="outline"
            size={compact ? "icon" : "lg"}
            className={cn(compact ? "rounded-full" : "rounded-full size-12 p-0")}
            disabled={status !== "connected"}
            onClick={toggleMute}
            title={muted ? t("livekitSession.unmute") : t("livekitSession.mute")}
            aria-label={muted ? t("livekitSession.unmute") : t("livekitSession.mute")}
          >
            {muted ? <MicOff className="size-5 text-destructive" /> : <Mic className="size-5" />}
          </Button>
          {canUseCamera && (
            <Button
              type="button"
              variant="outline"
              size={compact ? "icon" : "lg"}
              className={cn(compact ? "rounded-full" : "rounded-full size-12 p-0")}
              disabled={status !== "connected"}
              onClick={toggleCamera}
              title={cameraEnabled ? t("livekitSession.turnCameraOff") : t("livekitSession.turnCameraOn")}
              aria-label={cameraEnabled ? t("livekitSession.turnCameraOff") : t("livekitSession.turnCameraOn")}
            >
              {cameraEnabled ? <Video className="size-5" /> : <VideoOff className="size-5 text-muted-foreground" />}
            </Button>
          )}
          <Button
            type="button"
            size={compact ? "icon-lg" : "lg"}
            className={cn("rounded-full bg-destructive text-white hover:bg-destructive/90", !compact && "size-14 p-0")}
            onClick={leaveOrHangup}
            disabled={status === "connecting" || status === "reconnecting"}
            title={onHangup ? t("livekitSession.hangUp") : t("livekitSession.leave")}
            aria-label={onHangup ? t("livekitSession.hangUp") : t("livekitSession.leave")}
          >
            <PhoneOff className="size-5" />
          </Button>
          {(status === "failed" || status === "idle") && enabled && (
            <Button
              type="button"
              variant="outline"
              size={compact ? "icon" : "lg"}
              className={cn(compact ? "rounded-full" : "rounded-full size-12 p-0")}
              onClick={retry}
              title={t("livekitSession.retry")}
              aria-label={t("livekitSession.retry")}
            >
              <RotateCcw className="size-5" />
            </Button>
          )}
        </div>

        <ParticipantRoster participants={participants} compact={compact} />
      </div>

      <div ref={remoteAudioRef} className="hidden" aria-hidden />
    </section>
  )
}

function ParticipantRoster({
  participants,
  compact,
}: {
  participants: CallSessionParticipant[]
  compact: boolean
}) {
  const { t } = useI18n()

  if (participants.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border px-3 py-5 text-center text-xs text-muted-foreground">
        {t("livekitSession.waitingParticipants")}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <UsersRound className="size-3.5" />
          {t("livekitSession.participants")}
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">{participants.length}</span>
      </div>
      <div className={cn("grid gap-2", compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2")}>
        {participants.map((participant) => (
          <div
            key={participant.sid}
            className={cn(
              "flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 ring-1 transition",
              participant.speaking ? "bg-primary/10 ring-primary/30" : "bg-accent/35 ring-border",
            )}
          >
            <span
              className={cn(
                "size-2.5 rounded-full",
                participant.speaking ? "bg-primary" : participant.audio ? "bg-success" : "bg-muted-foreground/50",
              )}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-medium">{participantLabel(participant, t("livekitSession.unknownParticipant"))}</span>
                {participant.isLocal && <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">{t("livekitSession.you")}</Badge>}
              </div>
              <div className="truncate text-[11px] text-muted-foreground">{participant.identity}</div>
            </div>
            <div className="flex shrink-0 items-center gap-1 text-muted-foreground">
              {participant.audio ? <Mic className="size-3.5 text-success" /> : <MicOff className="size-3.5" />}
              {participant.video ? <Video className="size-3.5" /> : <VideoOff className="size-3.5" />}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
