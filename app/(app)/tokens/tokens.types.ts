import { TOKEN_TYPES } from "./tokens.constants"

export type TokenType = typeof TOKEN_TYPES[number]

export interface Grants {
  canPublish: boolean
  canSubscribe: boolean
  canPublishData: boolean
  canPublishSources: string[]
  canUpdateOwnMetadata: boolean
  hidden: boolean
  roomCreate: boolean
  roomList: boolean
  roomAdmin: boolean
  roomRecord: boolean
  ingressAdmin: boolean
  sipAdmin: boolean
  sipCall: boolean
}
