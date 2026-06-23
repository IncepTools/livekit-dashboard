"use client"

import { useEffect, useState, useMemo, useCallback } from "react"
import { Search, Filter, Users } from "lucide-react"
import { EmptyState } from "@/components/ui/empty-state"
import { TableSkeletonRows } from "@/components/ui/table-skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
  TableCell,
} from "@/components/ui/table"
import { useI18n } from "@/lib/i18n"
import { toast } from "sonner"
import type { Participant } from "../users.types"
import { ROLE_FILTER_OPTIONS, REFRESH_INTERVAL_MS } from "../users.constants"
import { ParticipantRow } from "./participant-row"

export function UsersView() {
  const { t } = useI18n()
  const [participants, setParticipants] = useState<Participant[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState("")
  const [roomFilter, setRoomFilter] = useState("all")
  const [roleFilter, setRoleFilter] = useState("all")

  const fetchParticipants = useCallback(async () => {
    try {
      const res = await fetch('/api/users')
      if (res.ok) {
        const data = await res.json()
        setParticipants(data.participants || [])
      }
    } catch (err) {
      console.error('Failed to fetch participants:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchParticipants()
    const interval = setInterval(fetchParticipants, REFRESH_INTERVAL_MS)
    return () => clearInterval(interval)
  }, [fetchParticipants])

  const rooms = useMemo(() => {
    const uniqueRooms = new Set(participants.map((p) => p.room))
    return Array.from(uniqueRooms).sort()
  }, [participants])

  const filtered = useMemo(() => {
    return participants.filter((p) => {
      const matchQuery = !query ||
        p.name.toLowerCase().includes(query.toLowerCase()) ||
        p.identity.toLowerCase().includes(query.toLowerCase()) ||
        p.room.toLowerCase().includes(query.toLowerCase())
      const matchRoom = roomFilter === "all" || p.room === roomFilter
      const matchRole = roleFilter === "all" || p.role === roleFilter
      return matchQuery && matchRoom && matchRole
    })
  }, [participants, query, roomFilter, roleFilter])

  const removeParticipant = useCallback(async (room: string, identity: string, name: string) => {
    try {
      const res = await fetch('/api/users', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ room, identity }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || `HTTP ${res.status}`)
      }

      toast.success(`${t("users.toast.removedPrefix")}${name}${t("users.toast.removedMiddle")}${room}`)
      await fetchParticipants()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("users.toast.removeFailed"))
    }
  }, [fetchParticipants, t])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight">{t("users.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t("users.subtitle")}</p>
        </div>
        <Button onClick={fetchParticipants} variant="outline" size="sm">
          {t("common.refresh")}
        </Button>
      </div>

      {/* Toolbar */}
      <div className="rounded-2xl bg-card ring-1 ring-border p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="size-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("users.search.placeholder")} className="ps-9" />
        </div>
        <Select value={roomFilter} onValueChange={setRoomFilter}>
          <SelectTrigger className="w-44">
            <Filter className="size-4 me-1" />
            <SelectValue placeholder={t("users.filters.allRooms")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("users.filters.allRooms")}</SelectItem>
            {rooms.map((room) => (
              <SelectItem key={room} value={room}>{room}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={roleFilter} onValueChange={setRoleFilter}>
          <SelectTrigger className="w-36">
            <SelectValue placeholder={t("users.filters.allRoles")} />
          </SelectTrigger>
          <SelectContent>
            {ROLE_FILTER_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>{t(opt.labelKey)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="ms-auto text-xs text-muted-foreground">
          {filtered.length} {t("users.count.of")} {participants.length} {t("users.count.participants")}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-card ring-1 ring-border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent border-border">
              <TableHead>{t("users.table.participant")}</TableHead>
              <TableHead>{t("users.table.room")}</TableHead>
              <TableHead>{t("users.table.role")}</TableHead>
              <TableHead>{t("users.table.media")}</TableHead>
              <TableHead>{t("users.table.joined")}</TableHead>
              <TableHead>{t("common.status")}</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableSkeletonRows rows={6} cols={7} />
            ) : filtered.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={7} className="p-0">
                  <EmptyState icon={Users} title={t("users.empty.title")} description={t("users.empty.description")} />
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((p) => (
                <ParticipantRow key={`${p.room}-${p.id}`} participant={p} onRemove={removeParticipant} />
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
