/**
 * VendorCallData — one optional row per call for calling-vendor callback data.
 * Keeps provider-specific fields out of the core calls table while preserving
 * a searchable one-to-one mapping and the raw payload for audit/debugging.
 */

import { DataTypes, Model, type Optional, type Sequelize } from "sequelize"

export interface VendorCallDataAttrs {
  id: number
  callId: number
  vendorCallId: string | null
  agentVendorId: string | null
  agentName: string | null
  agentUniqueId: string | null
  agentPhoneNumber: string | null
  phoneName: string | null
  userName: string | null
  apiKey: string | null
  campaignStatus: string | null
  fallbackRule: string | null
  transferType: string | null
  transferredTo: string | null
  participantAgentName: string | null
  participantNumber: string | null
  pickupTime: string | null
  exitStatus: string | null
  dialCount: string | null
  dialDid: string | null
  uui: string | null
  wrapUpDuration: string | null
  holdDuration: string | null
  confDuration: string | null
  audioFile: string | null
  callerConfAudioFile: string | null
  raw: unknown | null
}

type CreationAttrs = Optional<VendorCallDataAttrs, "id">

export class VendorCallData extends Model<VendorCallDataAttrs, CreationAttrs> implements VendorCallDataAttrs {
  declare id: number
  declare callId: number
  declare vendorCallId: string | null
  declare agentVendorId: string | null
  declare agentName: string | null
  declare agentUniqueId: string | null
  declare agentPhoneNumber: string | null
  declare phoneName: string | null
  declare userName: string | null
  declare apiKey: string | null
  declare campaignStatus: string | null
  declare fallbackRule: string | null
  declare transferType: string | null
  declare transferredTo: string | null
  declare participantAgentName: string | null
  declare participantNumber: string | null
  declare pickupTime: string | null
  declare exitStatus: string | null
  declare dialCount: string | null
  declare dialDid: string | null
  declare uui: string | null
  declare wrapUpDuration: string | null
  declare holdDuration: string | null
  declare confDuration: string | null
  declare audioFile: string | null
  declare callerConfAudioFile: string | null
  declare raw: unknown | null
  declare readonly createdAt: Date
  declare readonly updatedAt: Date
}

export function initVendorCallData(sequelize: Sequelize): typeof VendorCallData {
  VendorCallData.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      callId: { type: DataTypes.INTEGER, allowNull: false, unique: true },
      vendorCallId: { type: DataTypes.STRING, allowNull: true },
      agentVendorId: { type: DataTypes.STRING, allowNull: true },
      agentName: { type: DataTypes.STRING, allowNull: true },
      agentUniqueId: { type: DataTypes.STRING, allowNull: true },
      agentPhoneNumber: { type: DataTypes.STRING, allowNull: true },
      phoneName: { type: DataTypes.STRING, allowNull: true },
      userName: { type: DataTypes.STRING, allowNull: true },
      apiKey: { type: DataTypes.STRING, allowNull: true },
      campaignStatus: { type: DataTypes.STRING, allowNull: true },
      fallbackRule: { type: DataTypes.STRING, allowNull: true },
      transferType: { type: DataTypes.STRING, allowNull: true },
      transferredTo: { type: DataTypes.STRING, allowNull: true },
      participantAgentName: { type: DataTypes.STRING, allowNull: true },
      participantNumber: { type: DataTypes.STRING, allowNull: true },
      pickupTime: { type: DataTypes.STRING, allowNull: true },
      exitStatus: { type: DataTypes.STRING, allowNull: true },
      dialCount: { type: DataTypes.STRING, allowNull: true },
      dialDid: { type: DataTypes.STRING, allowNull: true },
      uui: { type: DataTypes.STRING, allowNull: true },
      wrapUpDuration: { type: DataTypes.STRING, allowNull: true },
      holdDuration: { type: DataTypes.STRING, allowNull: true },
      confDuration: { type: DataTypes.STRING, allowNull: true },
      audioFile: { type: DataTypes.TEXT, allowNull: true },
      callerConfAudioFile: { type: DataTypes.TEXT, allowNull: true },
      raw: { type: DataTypes.JSON, allowNull: true },
    },
    {
      sequelize,
      modelName: "VendorCallData",
      tableName: "vendor_call_data",
      indexes: [
        { fields: ["call_id"], unique: true },
        { fields: ["vendor_call_id"] },
        { fields: ["agent_vendor_id"] },
      ],
    },
  )
  return VendorCallData
}
