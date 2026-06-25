export interface Trunk {
  id: string
  name: string
  address: string
  numbers: string[]
}

export interface ActiveCall {
  id: number
  room: string | null
  participantIdentity: string | null
  sipCallId: string | null
  toNumber: string | null
  customerName: string | null
  error: string | null
  disconnectReason: string | null
}

export interface RecentCall {
  id: number
  direction: "inbound" | "outbound"
  status: string
  customerName: string | null
  customerPhone: string | null
  fromNumber: string | null
  toNumber: string | null
  createdAt: string
}

export interface LiveCall {
  id: number
  direction: "inbound" | "outbound"
  status: string
  room: string | null
  participantIdentity: string | null
  sipCallId: string | null
  toNumber: string | null
  fromNumber: string | null
  customerName: string | null
  customerPhone: string | null
}

export interface CallPollRow {
  status?: string
  room?: string | null
  participantIdentity?: string | null
  sipCallId?: string | null
  toNumber?: string | null
  customerName?: string | null
  error?: string | null
  disconnectReason?: string | null
}
