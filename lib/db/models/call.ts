/**
 * Call — one row per SIP call (inbound or outbound), mapping LiveKit
 * identifiers (room, participant, SIP call id, trunk) to full dialer detail
 * and lifecycle. Populated when a call is placed and updated from webhooks.
 */

import { DataTypes, Model, type Sequelize, type Optional } from "sequelize"

export type CallDirection = "inbound" | "outbound"
export type CallStatus =
  | "created" // request accepted, not yet ringing
  | "ringing"
  | "active" // answered / media flowing
  | "completed"
  | "failed"
  | "no_answer"
  | "busy"
  | "canceled"

export interface CallAttrs {
  id: number
  direction: CallDirection
  status: CallStatus
  // LiveKit identifier mapping
  room: string | null
  participantId: string | null // PA_...
  participantIdentity: string | null
  sipCallId: string | null // SCL_...
  trunkId: string | null // ST_...
  // Dialer detail
  fromNumber: string | null
  toNumber: string | null
  region: string | null
  // Lifecycle
  startedAt: Date | null // call placed / first seen
  answeredAt: Date | null
  endedAt: Date | null
  durationSec: number | null
  disconnectReason: string | null
  error: string | null
  metadata: unknown | null
}

type CreationAttrs = Optional<
  CallAttrs,
  | "id" | "status" | "room" | "participantId" | "participantIdentity" | "sipCallId" | "trunkId"
  | "fromNumber" | "toNumber" | "region" | "startedAt" | "answeredAt" | "endedAt"
  | "durationSec" | "disconnectReason" | "error" | "metadata"
>

export class Call extends Model<CallAttrs, CreationAttrs> implements CallAttrs {
  declare id: number
  declare direction: CallDirection
  declare status: CallStatus
  declare room: string | null
  declare participantId: string | null
  declare participantIdentity: string | null
  declare sipCallId: string | null
  declare trunkId: string | null
  declare fromNumber: string | null
  declare toNumber: string | null
  declare region: string | null
  declare startedAt: Date | null
  declare answeredAt: Date | null
  declare endedAt: Date | null
  declare durationSec: number | null
  declare disconnectReason: string | null
  declare error: string | null
  declare metadata: unknown | null
  declare readonly createdAt: Date
  declare readonly updatedAt: Date
}

export function initCall(sequelize: Sequelize): typeof Call {
  Call.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      direction: { type: DataTypes.STRING(8), allowNull: false },
      status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: "created" },
      room: { type: DataTypes.STRING, allowNull: true },
      participantId: { type: DataTypes.STRING, allowNull: true },
      participantIdentity: { type: DataTypes.STRING, allowNull: true },
      sipCallId: { type: DataTypes.STRING, allowNull: true, unique: true },
      trunkId: { type: DataTypes.STRING, allowNull: true },
      fromNumber: { type: DataTypes.STRING, allowNull: true },
      toNumber: { type: DataTypes.STRING, allowNull: true },
      region: { type: DataTypes.STRING, allowNull: true },
      startedAt: { type: DataTypes.DATE, allowNull: true },
      answeredAt: { type: DataTypes.DATE, allowNull: true },
      endedAt: { type: DataTypes.DATE, allowNull: true },
      durationSec: { type: DataTypes.INTEGER, allowNull: true },
      disconnectReason: { type: DataTypes.STRING, allowNull: true },
      error: { type: DataTypes.TEXT, allowNull: true },
      metadata: { type: DataTypes.JSON, allowNull: true },
    },
    {
      sequelize,
      modelName: "Call", // explicit — survives production minification
      tableName: "calls",
      indexes: [
        { fields: ["direction", "status"] },
        { fields: ["room"] },
        { fields: ["sip_call_id"], unique: true },
        { fields: ["trunk_id"] },
        { fields: ["created_at"] },
      ],
    },
  )
  return Call
}
