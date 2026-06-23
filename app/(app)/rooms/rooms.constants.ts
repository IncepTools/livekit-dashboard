import type { RoomEvent } from "./rooms.types";

export const ROOM_EVENTS: RoomEvent[] = [
  { ts: "12:48:21", t: "participant_joined", who: "Sara Ahmadi" },
  { ts: "12:47:02", t: "track_published", who: "Liam Chen" },
  { ts: "12:45:18", t: "recording_started", who: "system" },
  { ts: "12:44:01", t: "room_created", who: "system" },
];

export const ROOM_LOG_LINE_COUNT = 18;

export const ROOMS_TABLE_SKELETON_ROWS = 6;
