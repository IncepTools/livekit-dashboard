"use client"

import Link from "next/link"
import { MoreHorizontal, UserMinus, Mic, MicOff, Video, VideoOff, Monitor, Eye, Copy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { TableCell, TableRow } from "@/components/ui/table"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { StatusBadge } from "@/components/shared/status-badge"
import { useI18n } from "@/lib/i18n"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import type { Participant } from "../users.types"
import { initials, formatJoinedAt } from "../users.utils"

interface ParticipantRowProps {
  participant: Participant
  onRemove: (room: string, identity: string, name: string) => void
}

export function ParticipantRow({ participant: p, onRemove }: ParticipantRowProps) {
  const { t } = useI18n()

  return (
    <TableRow className="border-border">
      <TableCell>
        <div className="flex items-center gap-3">
          <Avatar className="size-8 ring-1 ring-border">
            <AvatarFallback className="bg-primary/15 text-primary text-xs font-semibold">{initials(p.name)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="text-sm font-medium truncate">{p.name}</div>
            <div className="text-[11px] text-muted-foreground font-mono truncate">{p.identity}</div>
          </div>
        </div>
      </TableCell>
      <TableCell>
        <Link href={`/rooms/${p.room}`} className="text-sm text-primary hover:underline font-mono">
          {p.room}
        </Link>
      </TableCell>
      <TableCell>
        <span className={cn(
          "inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md ring-1",
          p.role === "publisher"
            ? "text-primary bg-primary/10 ring-primary/20"
            : "text-muted-foreground bg-muted ring-border"
        )}>
          {p.role}
        </span>
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-1.5">
          {p.audio ? (
            <Mic className="size-3.5 text-success" />
          ) : (
            <MicOff className="size-3.5 text-muted-foreground" />
          )}
          {p.video ? (
            <Video className="size-3.5 text-success" />
          ) : (
            <VideoOff className="size-3.5 text-muted-foreground" />
          )}
          {p.screen && (
            <Monitor className="size-3.5 text-chart-2" />
          )}
        </div>
      </TableCell>
      <TableCell className="text-xs text-muted-foreground">
        {formatJoinedAt(p.joinedAt, t)}
      </TableCell>
      <TableCell>
        <StatusBadge variant={p.state === "active" ? "live" : "idle"} pulse={p.state === "active"}>
          {p.state}
        </StatusBadge>
      </TableCell>
      <TableCell>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-8">
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem asChild>
              <Link href={`/rooms/${p.room}`}>
                <Eye className="size-4" /> {t("users.row.viewRoom")}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => {
              navigator.clipboard.writeText(p.identity).catch(() => toast.error(t("users.toast.copyFailed")))
              toast.success(t("users.toast.identityCopied"))
            }}>
              <Copy className="size-4" /> {t("users.row.copyIdentity")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onClick={() => onRemove(p.room, p.identity, p.name)}
            >
              <UserMinus className="size-4" /> {t("users.row.removeFromRoom")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  )
}
