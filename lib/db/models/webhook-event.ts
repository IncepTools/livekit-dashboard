/**
 * WebhookEvent — every LiveKit / SIP webhook event, stored verbatim with
 * indexed columns for fast filtering and pagination on the Logs page.
 */

import { DataTypes, Model, type Sequelize, type Optional } from "sequelize"

export type EventSource = "livekit" | "sip" | "system"
export type EventLevel = "info" | "warn" | "error"

export interface WebhookEventAttrs {
  id: string
  ts: number // epoch seconds (event time)
  source: EventSource
  level: EventLevel
  event: string
  room: string | null
  participant: string | null
  callId: string | null
  sipCallId: string | null
  message: string | null
  raw: unknown | null
}

type CreationAttrs = Optional<WebhookEventAttrs, "room" | "participant" | "callId" | "sipCallId" | "message" | "raw">

export class WebhookEvent extends Model<WebhookEventAttrs, CreationAttrs> implements WebhookEventAttrs {
  declare id: string
  declare ts: number
  declare source: EventSource
  declare level: EventLevel
  declare event: string
  declare room: string | null
  declare participant: string | null
  declare callId: string | null
  declare sipCallId: string | null
  declare message: string | null
  declare raw: unknown | null
  declare readonly createdAt: Date
  declare readonly updatedAt: Date
}

export function initWebhookEvent(sequelize: Sequelize): typeof WebhookEvent {
  WebhookEvent.init(
    {
      id: { type: DataTypes.STRING, primaryKey: true },
      ts: { type: DataTypes.INTEGER, allowNull: false },
      source: { type: DataTypes.STRING(16), allowNull: false, defaultValue: "livekit" },
      level: { type: DataTypes.STRING(8), allowNull: false, defaultValue: "info" },
      event: { type: DataTypes.STRING(128), allowNull: false },
      room: { type: DataTypes.STRING, allowNull: true },
      participant: { type: DataTypes.STRING, allowNull: true },
      callId: { type: DataTypes.STRING, allowNull: true },
      sipCallId: { type: DataTypes.STRING, allowNull: true },
      message: { type: DataTypes.TEXT, allowNull: true },
      raw: { type: DataTypes.JSON, allowNull: true },
    },
    {
      sequelize,
      modelName: "WebhookEvent", // explicit — survives production minification
      tableName: "webhook_events",
      indexes: [
        { fields: ["ts"] },
        { fields: ["level", "ts"] },
        { fields: ["source", "ts"] },
        { fields: ["event", "ts"] },
        { fields: ["room", "ts"] },
        { fields: ["participant", "ts"] },
        { fields: ["call_id"] },
      ],
    },
  )
  return WebhookEvent
}
