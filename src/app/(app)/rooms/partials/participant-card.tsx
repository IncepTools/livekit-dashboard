"use client";

import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MoreHorizontal,
  MessageSquare,
  UserMinus,
  Wifi,
  Globe2,
  Monitor,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useI18n } from "@/lib/i18n";
import { toast } from "sonner";
import { cn, formatBytes } from "@/lib/utils";
import { initials, qualityVariant } from "../rooms.utils";
import type { ParticipantCardProps } from "../rooms.types";

export function ParticipantCard({ participant: p }: ParticipantCardProps) {
  const { t } = useI18n();

  return (
    <div className="rounded-2xl bg-card ring-1 ring-border p-4 hover:ring-ring/30 transition">
      <div className="flex items-start gap-3">
        <Avatar className="size-10 ring-1 ring-border">
          <AvatarFallback className="bg-primary/15 text-primary text-xs font-semibold">
            {initials(p.name)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <div className="text-sm font-semibold truncate">{p.name}</div>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
              {p.role}
            </span>
          </div>
          <div className="text-[11px] text-muted-foreground font-mono truncate">
            {p.identity}
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-7 -me-1">
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => toast(`${t("room.mute")} ${p.name}`)}>
              <MicOff className="size-4" /> {t("room.mute")}
            </DropdownMenuItem>
            <DropdownMenuItem>
              <VideoOff className="size-4" /> {t("room.disableCam")}
            </DropdownMenuItem>
            <DropdownMenuItem>
              <MessageSquare className="size-4" /> {t("room.message")}
            </DropdownMenuItem>
            <DropdownMenuItem className="text-destructive focus:text-destructive">
              <UserMinus className="size-4" /> {t("room.remove")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="mt-3 flex items-center gap-1.5">
        <span
          className={cn(
            "inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md ring-1",
            p.audio
              ? "text-success bg-success/10 ring-success/20"
              : "text-muted-foreground bg-muted ring-border",
          )}
        >
          {p.audio ? (
            <Mic className="size-3" />
          ) : (
            <MicOff className="size-3" />
          )}{" "}
          {t("room.badge.audio")}
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md ring-1",
            p.video
              ? "text-success bg-success/10 ring-success/20"
              : "text-muted-foreground bg-muted ring-border",
          )}
        >
          {p.video ? (
            <Video className="size-3" />
          ) : (
            <VideoOff className="size-3" />
          )}{" "}
          {t("room.badge.video")}
        </span>
        {p.screen && (
          <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md ring-1 text-chart-2 bg-chart-2/10 ring-chart-2/20">
            <Monitor className="size-3" /> {t("room.badge.screen")}
          </span>
        )}
        <StatusBadge variant={qualityVariant(p.quality)} className="ms-auto">
          {p.quality}
        </StatusBadge>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] font-mono">
        <div className="rounded-lg bg-accent/40 ring-1 ring-border px-2 py-1.5">
          <div className="text-muted-foreground">{t("rooms.participant.bitrate")}</div>
          <div className="text-foreground tabular-nums">
            {formatBytes(p.bitrateKbps)}
          </div>
        </div>
        <div className="rounded-lg bg-accent/40 ring-1 ring-border px-2 py-1.5">
          <div className="text-muted-foreground">{t("rooms.participant.ping")}</div>
          <div className="text-foreground tabular-nums">{p.pingMs}ms</div>
        </div>
        <div className="rounded-lg bg-accent/40 ring-1 ring-border px-2 py-1.5">
          <div className="text-muted-foreground">{t("rooms.participant.loss")}</div>
          <div className="text-foreground tabular-nums">{p.packetLoss}%</div>
        </div>
        <div className="rounded-lg bg-accent/40 ring-1 ring-border px-2 py-1.5 truncate">
          <div className="text-muted-foreground">{t("rooms.participant.device")}</div>
          <div className="text-foreground truncate">{p.device}</div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-3 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Globe2 className="size-3" /> {p.region}
        </span>
        <span className="inline-flex items-center gap-1">
          <Wifi className="size-3" /> {p.browser}
        </span>
      </div>
    </div>
  );
}
