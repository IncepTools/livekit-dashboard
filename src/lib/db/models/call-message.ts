/**
 * CallMessage — one transcript line per row (instead of a JSON blob on the call),
 * each carrying its own STT / LLM / TTS cost, latency and vendor. Indexed by
 * call so a conversation streams back in order and message-level cost is
 * queryable/aggregatable at scale.
 */

import { DataTypes, Model, type Sequelize, type Optional } from "sequelize"

export interface CallMessageAttrs {
  id: number
  callId: number
  idx: number
  externalId: string | null
  at: Date | null
  role: string | null
  speaker: string | null
  text: string
  sentiment: string | null
  intent: string | null
  language: string | null
  model: string | null
  tokens: number | null
  inputTokens: number | null
  outputTokens: number | null
  cachedTokens: number | null
  tokenEstimated: boolean | null
  sttSeconds: number | null
  ttsChars: number | null
  systemStats: unknown | null
  currency: string | null
  sttCost: number | null
  sttMs: number | null
  sttVendor: string | null
  llmCost: number | null
  llmMs: number | null
  llmVendor: string | null
  ttsCost: number | null
  ttsMs: number | null
  ttsVendor: string | null
}

type CreationAttrs = Optional<
  CallMessageAttrs,
  | "id" | "idx" | "externalId" | "at" | "role" | "speaker" | "sentiment" | "intent"
  | "language" | "model" | "tokens" | "inputTokens" | "outputTokens" | "cachedTokens" | "tokenEstimated"
  | "sttSeconds" | "ttsChars" | "systemStats" | "currency"
  | "sttCost" | "sttMs" | "sttVendor" | "llmCost" | "llmMs" | "llmVendor" | "ttsCost" | "ttsMs" | "ttsVendor"
>

export class CallMessage extends Model<CallMessageAttrs, CreationAttrs> implements CallMessageAttrs {
  declare id: number
  declare callId: number
  declare idx: number
  declare externalId: string | null
  declare at: Date | null
  declare role: string | null
  declare speaker: string | null
  declare text: string
  declare sentiment: string | null
  declare intent: string | null
  declare language: string | null
  declare model: string | null
  declare tokens: number | null
  declare inputTokens: number | null
  declare outputTokens: number | null
  declare cachedTokens: number | null
  declare tokenEstimated: boolean | null
  declare sttSeconds: number | null
  declare ttsChars: number | null
  declare systemStats: unknown | null
  declare currency: string | null
  declare sttCost: number | null
  declare sttMs: number | null
  declare sttVendor: string | null
  declare llmCost: number | null
  declare llmMs: number | null
  declare llmVendor: string | null
  declare ttsCost: number | null
  declare ttsMs: number | null
  declare ttsVendor: string | null
  declare readonly createdAt: Date
  declare readonly updatedAt: Date
}

export function initCallMessage(sequelize: Sequelize): typeof CallMessage {
  CallMessage.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      callId: { type: DataTypes.INTEGER, allowNull: false },
      idx: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      externalId: { type: DataTypes.STRING, allowNull: true },
      at: { type: DataTypes.DATE, allowNull: true },
      role: { type: DataTypes.STRING, allowNull: true },
      speaker: { type: DataTypes.STRING, allowNull: true },
      text: { type: DataTypes.TEXT, allowNull: false },
      sentiment: { type: DataTypes.STRING, allowNull: true },
      intent: { type: DataTypes.STRING, allowNull: true },
      language: { type: DataTypes.STRING, allowNull: true },
      model: { type: DataTypes.STRING, allowNull: true },
      tokens: { type: DataTypes.INTEGER, allowNull: true },
      inputTokens: { type: DataTypes.INTEGER, allowNull: true },
      outputTokens: { type: DataTypes.INTEGER, allowNull: true },
      cachedTokens: { type: DataTypes.INTEGER, allowNull: true },
      tokenEstimated: { type: DataTypes.BOOLEAN, allowNull: true },
      sttSeconds: { type: DataTypes.FLOAT, allowNull: true },
      ttsChars: { type: DataTypes.INTEGER, allowNull: true },
      systemStats: { type: DataTypes.JSON, allowNull: true },
      currency: { type: DataTypes.STRING(8), allowNull: true },
      sttCost: { type: DataTypes.FLOAT, allowNull: true },
      sttMs: { type: DataTypes.INTEGER, allowNull: true },
      sttVendor: { type: DataTypes.STRING, allowNull: true },
      llmCost: { type: DataTypes.FLOAT, allowNull: true },
      llmMs: { type: DataTypes.INTEGER, allowNull: true },
      llmVendor: { type: DataTypes.STRING, allowNull: true },
      ttsCost: { type: DataTypes.FLOAT, allowNull: true },
      ttsMs: { type: DataTypes.INTEGER, allowNull: true },
      ttsVendor: { type: DataTypes.STRING, allowNull: true },
    },
    {
      sequelize,
      modelName: "CallMessage",
      tableName: "call_messages",
      indexes: [
        { fields: ["call_id", "idx"] },
        { fields: ["call_id", "external_id"] },
      ],
    },
  )
  return CallMessage
}
