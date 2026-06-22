"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Room,
  RoomEvent,
  RemoteTrack,
  RemoteParticipant,
  RemoteTrackPublication,
  createLocalVideoTrack,
  setLogLevel,
} from "livekit-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";

function wsUrlFromHttp(url?: string | null) {
  if (!url) return "";
  return url.replace(/^http/i, "ws");
}

function fmtDuration(total: number) {
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0
    ? `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
    : `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function JoinView() {
  // Reduce SDK noise in dev; keep console cleaner
  try {
    setLogLevel("error");
  } catch {}
  const [roomName, setRoomName] = useState("");
  const [identity, setIdentity] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [enableMic, setEnableMic] = useState(true);
  const [enableCam, setEnableCam] = useState(false);
  const [duration, setDuration] = useState(0);
  const [speakers, setSpeakers] = useState<string[]>([]);
  const [participants, setParticipants] = useState<
    Array<{
      sid: string;
      identity: string;
      name?: string;
      audio: boolean;
      video: boolean;
    }>
  >([]);
  const [lkRoom, setLkRoom] = useState<Room | null>(null);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteContainerRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);

  // Prefill from URL
  useEffect(() => {
    const u = new URL(window.location.href);
    const r = u.searchParams.get("room");
    const id = u.searchParams.get("identity");
    if (r) setRoomName(r);
    if (id) setIdentity(id);
    if (!id) setIdentity(`user_${Math.random().toString(36).slice(2, 8)}`);
    const mic = u.searchParams.get("mic");
    const vid = u.searchParams.get("video");
    if (mic === "0") setEnableMic(false);
    if (mic === "1") setEnableMic(true);
    if (vid === "0") setEnableCam(false);
    if (vid === "1") setEnableCam(true);
  }, []);

  // Cleanup media on unmount
  const cleanupMedia = useCallback(() => {
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    const cont = remoteContainerRef.current;
    if (cont) {
      cont.querySelectorAll("video, audio").forEach((n) => {
        const el = n as HTMLMediaElement;
        el.srcObject = null;
        n.remove();
      });
    }
  }, []);
  useEffect(() => () => cleanupMedia(), [cleanupMedia]);

  // Call duration timer
  useEffect(() => {
    if (connected) {
      timerRef.current = window.setInterval(
        () => setDuration((d) => d + 1),
        1000,
      );
      return () => {
        if (timerRef.current) window.clearInterval(timerRef.current);
        timerRef.current = null;
      };
    } else {
      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = null;
      setDuration(0);
    }
  }, [connected]);

  async function getToken(grants: Record<string, unknown>) {
    const res = await fetch("/api/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(grants),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new Error((d as any).error || "Failed to fetch token");
    }
    return (await res.json()) as { token: string; url: string };
  }

  const refreshRoster = useCallback((r: Room) => {
    const list = Array.from(r.participants.values()).map((p) => ({
      sid: p.sid,
      identity: p.identity,
      name: p.name || undefined,
      audio: p.isMicrophoneEnabled,
      video: p.isCameraEnabled,
    }));
    setParticipants([
      {
        sid: r.localParticipant.sid,
        identity: r.localParticipant.identity,
        name: r.localParticipant.name || undefined,
        audio: r.localParticipant.isMicrophoneEnabled,
        video: r.localParticipant.isCameraEnabled,
      },
      ...list,
    ]);
  }, []);

  const attachRemote = useCallback(
    (_p: RemoteParticipant, pub: RemoteTrackPublication) => {
      if (!pub.track || !remoteContainerRef.current) return;
      const tag = pub.kind === "video" ? "video" : "audio";
      const el = document.createElement(tag) as HTMLMediaElement;
      el.autoplay = true;
      el.playsInline = true;
      el.muted = false;
      if (tag === "video") (el as HTMLVideoElement).controls = false;
      pub.track.attach(el);
      remoteContainerRef.current.appendChild(el);
    },
    [],
  );

  const detachRemote = useCallback(
    (_p: RemoteParticipant, _pub: RemoteTrackPublication | RemoteTrack) => {
      // Best-effort cleanup — remove all and let subsequent subscribe events rebuild
      if (!remoteContainerRef.current) return;
      remoteContainerRef.current
        .querySelectorAll("video, audio")
        .forEach((n) => {
          const el = n as HTMLMediaElement;
          el.srcObject = null;
          n.remove();
        });
    },
    [],
  );

  const join = useCallback(async () => {
    const rn = roomName.trim();
    const id = identity.trim();
    if (!rn) return toast.error("Room is required");
    if (!id) return toast.error("Identity is required");
    setConnecting(true);
    try {
      const { token, url } = await getToken({
        identity: id,
        room: rn,
        canPublish: enableMic || enableCam,
        canSubscribe: true,
        canPublishData: true,
        ttlSeconds: 3600,
        name: id,
      });
      if (!token || !url) {
        throw new Error("Missing token or server URL from /api/tokens");
      }
      const ws = wsUrlFromHttp(url);
      if (!ws) throw new Error("LIVEKIT_URL is not set on the server");

      const r = new Room({ adaptiveStream: true, dynacast: true });
      r.on(RoomEvent.TrackSubscribed, attachRemote)
        .on(RoomEvent.TrackUnsubscribed, detachRemote)
        .on(RoomEvent.ParticipantConnected, () => refreshRoster(r))
        .on(RoomEvent.ParticipantDisconnected, () => refreshRoster(r))
        .on(RoomEvent.ActiveSpeakersChanged, (ps) =>
          setSpeakers(ps.map((p) => p.sid)),
        );

      if (
        typeof navigator !== "undefined" &&
        navigator &&
        (navigator as any).onLine === false
      ) {
        throw new Error(
          "You appear to be offline. Check your network and try again.",
        );
      }
      await r.connect(ws, token, { maxRetries: 3 });

      if (enableMic) {
        try {
          await r.localParticipant.setMicrophoneEnabled(true);
        } catch {}
      }
      if (enableCam) {
        try {
          const cam = await createLocalVideoTrack();
          await r.localParticipant.publishTrack(cam);
          if (localVideoRef.current) {
            cam.attach(localVideoRef.current);
            localVideoRef.current.muted = true;
            localVideoRef.current.autoplay = true;
            localVideoRef.current.playsInline = true;
          }
        } catch {}
      }

      setLkRoom(r);
      setConnected(true);
      refreshRoster(r);
      toast.success("Joined room");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to join";
      toast.error(msg);
    } finally {
      setConnecting(false);
    }
  }, [
    roomName,
    identity,
    enableMic,
    enableCam,
    attachRemote,
    detachRemote,
    refreshRoster,
  ]);

  const leave = useCallback(async () => {
    try {
      await lkRoom?.disconnect();
    } catch {}
    cleanupMedia();
    setLkRoom(null);
    setConnected(false);
    setParticipants([]);
    setSpeakers([]);
  }, [lkRoom, cleanupMedia]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight">
            Join Room
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Join via web like a professional meeting client.
          </p>
        </div>
        {connected && (
          <div className="rounded-xl bg-accent/40 ring-1 ring-border px-3 py-1.5 text-sm tabular-nums">
            In call · {roomName} · {fmtDuration(duration)} ·{" "}
            {participants.length} users
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-2xl bg-card ring-1 ring-border p-6 space-y-4">
          <div className="space-y-2">
            <Label>Room</Label>
            <Input
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="support-line"
            />
          </div>
          <div className="space-y-2">
            <Label>Identity</Label>
            <Input
              value={identity}
              onChange={(e) => setIdentity(e.target.value)}
              placeholder="user_1234"
            />
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Switch
                checked={enableMic}
                onCheckedChange={setEnableMic}
                id="mic"
              />
              <Label htmlFor="mic">Microphone</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                checked={enableCam}
                onCheckedChange={setEnableCam}
                id="cam"
              />
              <Label htmlFor="cam">Camera</Label>
            </div>
          </div>
          {!connected ? (
            <Button onClick={join} disabled={connecting}>
              {connecting ? "Joining…" : "Join"}
            </Button>
          ) : (
            <div className="flex items-center gap-2">
              <Button variant="destructive" onClick={leave}>
                Leave
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  lkRoom?.localParticipant.setMicrophoneEnabled((v) => !v)
                }
              >
                Toggle Mic
              </Button>
              <Button
                variant="outline"
                onClick={async () => {
                  const enabled = lkRoom?.localParticipant.isCameraEnabled;
                  if (enabled) {
                    await lkRoom?.localParticipant.setCameraEnabled(false);
                    if (localVideoRef.current)
                      localVideoRef.current.srcObject = null;
                  } else {
                    try {
                      const cam = await createLocalVideoTrack();
                      await lkRoom?.localParticipant.publishTrack(cam);
                      if (localVideoRef.current)
                        cam.attach(localVideoRef.current);
                    } catch {}
                  }
                }}
              >
                Toggle Cam
              </Button>
            </div>
          )}
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="rounded-2xl bg-card ring-1 ring-border p-3">
            <div className="text-xs text-muted-foreground">
              Local preview {enableCam ? "" : "(camera off)"}
            </div>
            <div className="mt-2 aspect-video rounded-xl overflow-hidden bg-black grid place-items-center">
              {enableCam ? (
                <video
                  ref={localVideoRef}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-xs text-muted-foreground">
                  Camera is off — audio-only
                </div>
              )}
            </div>
          </div>
          <div className="rounded-2xl bg-card ring-1 ring-border p-3">
            <div className="text-xs text-muted-foreground">Remote media</div>
            <div
              ref={remoteContainerRef}
              className="mt-2 grid grid-cols-2 md:grid-cols-3 gap-2"
            >
              {/* Remote media elements appended here */}
            </div>
          </div>

          <div className="rounded-2xl bg-card ring-1 ring-border p-3">
            <div className="text-xs text-muted-foreground mb-2">
              Participants
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {participants.map((p) => (
                <div
                  key={p.sid}
                  className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ring-1 ${speakers.includes(p.sid) ? "ring-primary bg-primary/10" : "ring-border bg-accent/40"}`}
                >
                  <span
                    className="inline-flex size-2 rounded-full"
                    style={{
                      backgroundColor: speakers.includes(p.sid)
                        ? "var(--primary)"
                        : "var(--muted-foreground)",
                    }}
                  />
                  <span className="text-sm font-medium truncate">
                    {p.name || p.identity}
                  </span>
                  <span className="ms-auto text-xs text-muted-foreground">
                    {p.audio ? "mic on" : "mic off"} ·{" "}
                    {p.video ? "cam on" : "cam off"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
