export interface InboundTrunk {
  id: string
  name: string
  numbers: string[]
  allowedNumbers: string[]
  authUsername: string
  krispEnabled: boolean
  createdAt: string | null
}

export interface OutboundTrunk {
  id: string
  name: string
  address: string
  transport: string
  destinationCountry: string
  numbers: string[]
  authUsername: string
  createdAt: string | null
}

export interface DispatchRule {
  id: string
  name: string
  type: string
  roomName: string
  roomPrefix: string
  pin: string
  trunkIds: string[]
  createdAt: string | null
}
