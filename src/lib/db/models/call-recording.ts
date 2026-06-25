/**
 * CallRecording — one row per recording/egress artifact for a call, instead of
 * an array embedded on the call. Lets recordings be listed and served per call.
 */

import { DataTypes, Model, type Sequelize, type Optional } from "sequelize"

export interface CallRecordingAttrs {
  id: number
  callId: number
  url: string | null
  kind: string | null
  mimeType: string | null
  durationSec: number | null
  sizeBytes: number | null
  egressId: string | null
  startedAt: Date | null
}

type CreationAttrs = Optional<
  CallRecordingAttrs,
  "id" | "url" | "kind" | "mimeType" | "durationSec" | "sizeBytes" | "egressId" | "startedAt"
>

export class CallRecording extends Model<CallRecordingAttrs, CreationAttrs> implements CallRecordingAttrs {
  declare id: number
  declare callId: number
  declare url: string | null
  declare kind: string | null
  declare mimeType: string | null
  declare durationSec: number | null
  declare sizeBytes: number | null
  declare egressId: string | null
  declare startedAt: Date | null
  declare readonly createdAt: Date
  declare readonly updatedAt: Date
}

export function initCallRecording(sequelize: Sequelize): typeof CallRecording {
  CallRecording.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      callId: { type: DataTypes.INTEGER, allowNull: false },
      url: { type: DataTypes.TEXT, allowNull: true },
      kind: { type: DataTypes.STRING, allowNull: true },
      mimeType: { type: DataTypes.STRING, allowNull: true },
      durationSec: { type: DataTypes.INTEGER, allowNull: true },
      sizeBytes: { type: DataTypes.INTEGER, allowNull: true },
      egressId: { type: DataTypes.STRING, allowNull: true },
      startedAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      modelName: "CallRecording",
      tableName: "call_recordings",
      indexes: [{ fields: ["call_id"] }],
    },
  )
  return CallRecording
}
