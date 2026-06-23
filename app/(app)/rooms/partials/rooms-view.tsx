"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  MoreHorizontal,
  Eye,
  Trash2,
  Copy,
  Link2,
  ScrollText,
  Plus,
  Filter,
  Mic,
  Video,
  Disc,
  Radio,
} from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/shared/status-badge";
import { useRooms } from "@/hooks/useRooms";
import { useI18n } from "@/lib/i18n";
import { toast } from "sonner";
import { cn, formatDuration } from "@/lib/utils";
import { ROOMS_TABLE_SKELETON_ROWS } from "../rooms.constants";
import { formatKbps } from "../rooms.utils";

export function RoomsView() {
  const { t } = useI18n();
  const { rooms, loading, refetch } = useRooms();
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState<string>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [roomName, setRoomName] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const regions = useMemo(() => {
    const set = new Set<string>();
    for (const r of rooms) if (r.region) set.add(r.region);
    return Array.from(set).sort();
  }, [rooms]);

  const filtered = useMemo(() => {
    return rooms.filter((r) => {
      const matchQ =
        !query ||
        r.name.toLowerCase().includes(query.toLowerCase()) ||
        r.id.toLowerCase().includes(query.toLowerCase());
      const matchR = region === "all" || r.region === region;
      return matchQ && matchR;
    });
  }, [rooms, query, region]);

  const allSelected =
    filtered.length > 0 && filtered.every((r) => selected.has(r.id));

  function toggleAll() {
    if (allSelected) {
      const next = new Set(selected);
      filtered.forEach((r) => next.delete(r.id));
      setSelected(next);
    } else {
      const next = new Set(selected);
      filtered.forEach((r) => next.add(r.id));
      setSelected(next);
    }
  }

  function toggleRow(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  async function createRoom() {
    const name = roomName.trim();
    if (!name) {
      toast.error(t("rooms.create.nameRequired"));
      return;
    }

    setIsCreating(true);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      const data = await res.json();
      toast.success(
        `${t("rooms.create.successPrefix")} ${data.room?.name ?? name} ${t("rooms.create.successSuffix")}`,
      );
      setRoomName("");
      setDialogOpen(false);
      await refetch();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("rooms.create.error"),
      );
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight">
            {t("rooms.title")}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("rooms.subtitle")}
          </p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="size-4" /> {t("rooms.new")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("rooms.create.title")}</DialogTitle>
              <DialogDescription>
                {t("rooms.create.description")}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <label className="block text-sm font-medium text-muted-foreground">
                {t("rooms.create.nameLabel")}
              </label>
              <Input
                value={roomName}
                onChange={(event) => setRoomName(event.target.value)}
                placeholder={t("rooms.create.namePlaceholder")}
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button
                variant="secondary"
                type="button"
                onClick={() => setDialogOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button type="button" onClick={createRoom} disabled={isCreating}>
                {isCreating
                  ? t("rooms.create.submitting")
                  : t("rooms.create.submit")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Toolbar */}
      <div className="rounded-2xl bg-card ring-1 ring-border p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="size-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("common.search")}
            className="ps-9"
          />
        </div>
        <Select value={region} onValueChange={setRegion}>
          <SelectTrigger className="w-44">
            <Filter className="size-4 me-1" />
            <SelectValue placeholder={t("common.region")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("rooms.filter.allRegions")}</SelectItem>
            {regions.map((r) => (
              <SelectItem key={r} value={r}>
                {r}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {selected.size > 0 && (
          <div className="flex items-center gap-2 ms-auto">
            <span className="text-xs text-muted-foreground">
              {selected.size} {t("rooms.bulk.selectedSuffix")}
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                toast(
                  `${t("rooms.bulk.disconnectedPrefix")} ${selected.size} ${t("rooms.bulk.disconnectedSuffix")}`,
                )
              }
            >
              {t("rooms.disconnect")}
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                setSelected(new Set());
                toast.success(t("rooms.bulk.deleted"));
              }}
            >
              <Trash2 className="size-4" /> {t("common.delete")}
            </Button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-card ring-1 ring-border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent border-border">
              <TableHead className="w-10">
                <Checkbox
                  checked={allSelected}
                  onCheckedChange={toggleAll}
                  aria-label={t("rooms.selectAll")}
                />
              </TableHead>
              <TableHead>{t("rooms.name")}</TableHead>
              <TableHead>{t("common.status")}</TableHead>
              <TableHead className="text-end">
                {t("rooms.participants")}
              </TableHead>
              <TableHead>{t("common.region")}</TableHead>
              <TableHead>{t("rooms.codec")}</TableHead>
              <TableHead className="text-end">{t("rooms.bitrate")}</TableHead>
              <TableHead className="text-end">{t("common.duration")}</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: ROOMS_TABLE_SKELETON_ROWS }).map((_, i) => (
                <TableRow key={`s-${i}`} className="hover:bg-transparent">
                  <TableCell>
                    <Skeleton className="h-5 w-5 rounded" />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Skeleton className="size-8 rounded-lg" />
                      <div className="min-w-0 flex-1">
                        <Skeleton className="h-4 w-40" />
                        <Skeleton className="h-3 w-32 mt-1" />
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-5 w-16" />
                  </TableCell>
                  <TableCell className="text-end">
                    <Skeleton className="h-5 w-14 ms-auto" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-14" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-5 w-16" />
                  </TableCell>
                  <TableCell className="text-end">
                    <Skeleton className="h-5 w-16 ms-auto" />
                  </TableCell>
                  <TableCell className="text-end">
                    <Skeleton className="h-5 w-16 ms-auto" />
                  </TableCell>
                  <TableCell />
                </TableRow>
              ))
            ) : filtered.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={9} className="p-0">
                  <EmptyState
                    icon={Radio}
                    title={t("rooms.empty")}
                    description={t("rooms.emptyDescription")}
                  />
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((r) => (
                <TableRow
                  key={r.id}
                  className={cn(
                    "border-border",
                    selected.has(r.id) && "bg-accent/40",
                  )}
                >
                  <TableCell>
                    <Checkbox
                      checked={selected.has(r.id)}
                      onCheckedChange={() => toggleRow(r.id)}
                      aria-label={t("rooms.selectRow")}
                    />
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/rooms/${r.id}`}
                      className="group flex items-center gap-3"
                    >
                      <div className="size-8 rounded-lg bg-primary/10 ring-1 ring-primary/20 grid place-items-center">
                        <Mic className="size-3.5 text-primary" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium group-hover:text-primary transition truncate">
                          {r.name}
                        </div>
                        <div className="text-[11px] text-muted-foreground font-mono truncate">
                          {r.id}
                        </div>
                      </div>
                      {r.recording && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-destructive bg-destructive/10 ring-1 ring-destructive/20 px-1.5 py-0.5 rounded-md ms-2">
                          <Disc className="size-2.5 animate-pulse-dot" /> REC
                        </span>
                      )}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <StatusBadge variant={r.status} pulse={r.status === "live"}>
                      {r.status}
                    </StatusBadge>
                  </TableCell>
                  <TableCell className="text-end tabular-nums">
                    <span className="font-medium">{r.participants}</span>
                    <span className="text-muted-foreground">
                      {" "}
                      / {r.maxParticipants}
                    </span>
                  </TableCell>
                  <TableCell className="text-xs font-mono text-muted-foreground">
                    {r.region}
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1 text-xs font-mono px-1.5 py-0.5 rounded-md bg-accent ring-1 ring-border">
                      <Video className="size-3" /> {r.codec}
                    </span>
                  </TableCell>
                  <TableCell className="text-end tabular-nums text-sm">
                    {formatKbps(r.bitrate)}
                  </TableCell>
                  <TableCell className="text-end tabular-nums text-sm">
                    {formatDuration(r.durationSeconds)}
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
                          <Link href={`/rooms/${r.id}`}>
                            <Eye className="size-4" /> {t("rooms.inspect")}
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => {
                            navigator.clipboard
                              .writeText(r.id)
                              .catch(() => toast.error(t("rooms.copyFailed")));
                            toast.success(t("common.copied"));
                          }}
                        >
                          <Copy className="size-4" /> {t("rooms.copyId")}
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link
                            href={`/join?room=${r.id}&mic=1&video=0`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Link2 className="size-4" /> {t("rooms.answerAudio")}
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem>
                          <ScrollText className="size-4" />{" "}
                          {t("rooms.viewLogs")}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-destructive focus:text-destructive">
                          <Trash2 className="size-4" /> {t("rooms.deleteRoom")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {t("rooms.pagination.showingPrefix")} {filtered.length}{" "}
          {t("rooms.pagination.showingMiddle")} {rooms.length}{" "}
          {t("rooms.pagination.showingSuffix")}
        </span>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" disabled>
            {t("rooms.pagination.previous")}
          </Button>
          <Button variant="outline" size="sm">
            {t("rooms.pagination.next")}
          </Button>
        </div>
      </div>
    </div>
  );
}
