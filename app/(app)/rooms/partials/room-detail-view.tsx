"use client";

import Link from "next/link";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/shared/status-badge";
import { MetricChart } from "@/components/shared/metric-chart";
import { useI18n } from "@/lib/i18n";
import { toast } from "sonner";
import { formatBytes } from "@/lib/utils";
import { useParticipants } from "../rooms.hooks";
import { ParticipantCard } from "./participant-card";
import { ROOM_EVENTS, ROOM_LOG_LINE_COUNT } from "../rooms.constants";
import type { RoomDetailViewProps, RoomStat } from "../rooms.types";
import { env } from "@/env.mjs";

export function RoomDetailView({ roomId }: RoomDetailViewProps) {
  const { t } = useI18n();
  const { participants } = useParticipants(roomId);

  const region = env.NEXT_PUBLIC_LIVEKIT_REGION ?? "auto";
  const roomStatus =
    participants.length > 0 ? ("live" as const) : ("idle" as const);
  const totalBitrate = participants.reduce(
    (sum, participant) => sum + participant.bitrateKbps,
    0,
  );

  const stats: RoomStat[] = [
    { l: t("rooms.participants"), v: `${participants.length}` },
    { l: t("common.region"), v: region },
    { l: t("rooms.codec"), v: "VP8" },
    { l: t("rooms.bitrate"), v: formatBytes(totalBitrate) },
    { l: t("common.duration"), v: t("room.durationUnknown") },
    { l: t("dashboard.transports"), v: `${participants.length}` },
  ];

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-1 text-xs text-muted-foreground">
        <Link
          href="/rooms"
          className="hover:text-foreground inline-flex items-center gap-1"
        >
          <ArrowLeft className="size-3" /> {t("nav.rooms")}
        </Link>
        <ChevronRight className="size-3" />
        <span className="text-foreground font-mono">{roomId}</span>
      </div>

      {/* Header */}
      <div className="rounded-2xl bg-card ring-1 ring-border p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-semibold tracking-tight truncate">
                {roomId}
              </h1>
              <StatusBadge variant={roomStatus} pulse={roomStatus === "live"}>
                {roomStatus === "live" ? t("common.live") : t("room.idle")}
              </StatusBadge>
            </div>
            <div className="text-xs font-mono text-muted-foreground">
              {roomId}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link
                href={`/join?room=${roomId}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("room.join")}
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard
                  .writeText(roomId)
                  .catch(() => toast.error(t("rooms.copyFailed")));
                toast.success(t("common.copied"));
              }}
            >
              {t("rooms.copyId")}
            </Button>
            <Button variant="destructive" size="sm">
              {t("rooms.disconnect")}
            </Button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {stats.map((s) => (
            <div
              key={s.l}
              className="rounded-xl bg-accent/40 ring-1 ring-border p-3"
            >
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                {s.l}
              </div>
              <div className="mt-1 text-sm font-semibold tabular-nums">
                {s.v}
              </div>
            </div>
          ))}
        </div>
      </div>

      <Tabs defaultValue="participants">
        <TabsList className="bg-card ring-1 ring-border">
          <TabsTrigger value="participants">
            {t("room.tabs.participants")}
          </TabsTrigger>
          <TabsTrigger value="tracks">{t("room.tabs.tracks")}</TabsTrigger>
          <TabsTrigger value="events">{t("room.tabs.events")}</TabsTrigger>
          <TabsTrigger value="stats">{t("room.tabs.stats")}</TabsTrigger>
          <TabsTrigger value="logs">{t("room.tabs.logs")}</TabsTrigger>
        </TabsList>

        <TabsContent value="participants" className="mt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {participants.map((p) => (
              <ParticipantCard key={p.id} participant={p} />
            ))}
          </div>
        </TabsContent>

        <TabsContent value="tracks" className="mt-4">
          <div className="rounded-2xl bg-card ring-1 ring-border p-6 text-center text-sm text-muted-foreground">
            {t("room.tracks.inspectorPrefix")} {participants.length * 2}{" "}
            {t("room.tracks.inspectorSuffix")}
          </div>
        </TabsContent>

        <TabsContent value="events" className="mt-4 space-y-2">
          {ROOM_EVENTS.map((e, i) => (
            <div
              key={i}
              className="flex items-center gap-3 rounded-xl bg-card ring-1 ring-border px-4 py-2.5 text-sm"
            >
              <span className="font-mono text-xs text-muted-foreground">
                {e.ts}
              </span>
              <span className="font-medium">{e.t}</span>
              <span className="text-muted-foreground ms-auto text-xs">
                {e.who}
              </span>
            </div>
          ))}
        </TabsContent>

        <TabsContent
          value="stats"
          className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-4"
        >
          <MetricChart
            title={t("room.stats.bitrate")}
            series="single"
            height={240}
          />
          <MetricChart
            title={t("room.stats.participants")}
            series="participants"
            height={240}
          />
          <MetricChart
            title={t("room.stats.packetLoss")}
            series="traffic"
            height={200}
          />
          <MetricChart
            title={t("room.stats.cpuRam")}
            series="cpuRam"
            height={200}
          />
        </TabsContent>

        <TabsContent value="logs" className="mt-4">
          <div className="rounded-2xl bg-card ring-1 ring-border p-4 font-mono text-xs space-y-1 max-h-[400px] overflow-auto scrollbar-thin">
            {Array.from({ length: ROOM_LOG_LINE_COUNT }).map((_, i) => (
              <div key={i} className="flex gap-3 py-0.5">
                <span className="text-muted-foreground">
                  12:{(48 - i).toString().padStart(2, "0")}:21
                </span>
                <span className="text-chart-2">INFO</span>
                <span className="text-foreground">
                  livekit: track published video/h264 1080p — peer_{i}
                </span>
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
