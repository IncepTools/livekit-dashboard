import type { Participant } from "@/lib/mock-data";

export interface RoomDetailViewProps {
  roomId: string;
}

export interface ParticipantCardProps {
  participant: Participant;
}

export interface RoomEvent {
  ts: string;
  t: string;
  who: string;
}

export interface RoomStat {
  l: string;
  v: string;
}
