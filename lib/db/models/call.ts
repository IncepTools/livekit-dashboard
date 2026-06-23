/**
 * Call — one row per SIP call (inbound or outbound), mapping LiveKit
 * identifiers (room, participant, SIP call id, trunk) to full dialer detail
 * and lifecycle. Populated when a call is placed and updated from webhooks.
 */

import { DataTypes, Model, type Sequelize, type Optional } from "sequelize";

export type CallDirection = "inbound" | "outbound";
export type CallStatus =
  | "created" // request accepted, not yet ringing
  | "ringing"
  | "active" // answered / media flowing
  | "completed"
  | "failed"
  | "no_answer"
  | "busy"
  | "canceled"
  | "dropped"; // force-ended: agent removed, agent-alone-before-customer, or idle cleanup

export interface CallAttrs {
  id: number;
  direction: CallDirection;
  status: CallStatus;
  // LiveKit identifier mapping
  room: string | null;
  participantId: string | null; // PA_...
  participantIdentity: string | null;
  sipCallId: string | null; // SCL_...
  trunkId: string | null; // ST_...
  // Dialer detail
  fromNumber: string | null;
  toNumber: string | null;
  region: string | null;
  // Lifecycle
  startedAt: Date | null; // call placed / first seen
  answeredAt: Date | null;
  endedAt: Date | null;
  durationSec: number | null;
  waitDurationSec: number | null; // caller/request start -> answer
  talkDurationSec: number | null; // answered -> ended
  totalDurationSec: number | null; // started -> ended
  roomDurationSec: number | null; // LiveKit room_started -> room_finished
  cleanupDurationSec: number | null; // call ended -> room deleted
  callerDurationSec: number | null; // SIP/caller participant joined -> left
  agentDurationSec: number | null; // agent participant joined -> left
  disconnectReason: string | null;
  error: string | null;
  // Call-center CRM detail populated from webhooks and editable from the UI.
  customerRefId: number | null; // FK -> customers.id
  customerId: string | null; // external CRM id
  customerName: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  customerCompany: string | null;
  agentId: string | null;
  agentName: string | null;
  queueName: string | null;
  campaignName: string | null;
  vendorName: string | null;
  vendor: unknown | null;
  language: string | null;
  intent: string | null;
  disposition: string | null;
  priority: string | null;
  sentiment: string | null;
  summary: string | null;
  notes: string | null;
  costTotal: number | null;
  currency: string | null;
  tags: unknown | null;
  flags: unknown | null;
  costs: unknown | null;
  latency: unknown | null;
  quality: unknown | null;
  crm: unknown | null;
  metadata: unknown | null;
}

type CreationAttrs = Optional<
  CallAttrs,
  | "id"
  | "status"
  | "room"
  | "participantId"
  | "participantIdentity"
  | "sipCallId"
  | "trunkId"
  | "fromNumber"
  | "toNumber"
  | "region"
  | "startedAt"
  | "answeredAt"
  | "endedAt"
  | "durationSec"
  | "waitDurationSec"
  | "talkDurationSec"
  | "totalDurationSec"
  | "roomDurationSec"
  | "cleanupDurationSec"
  | "callerDurationSec"
  | "agentDurationSec"
  | "disconnectReason"
  | "error"
  | "metadata"
  | "customerRefId"
  | "customerId"
  | "customerName"
  | "customerPhone"
  | "customerEmail"
  | "customerCompany"
  | "agentId"
  | "agentName"
  | "queueName"
  | "campaignName"
  | "vendorName"
  | "vendor"
  | "language"
  | "intent"
  | "disposition"
  | "priority"
  | "sentiment"
  | "summary"
  | "notes"
  | "costTotal"
  | "currency"
  | "tags"
  | "flags"
  | "costs"
  | "latency"
  | "quality"
  | "crm"
>;

export class Call extends Model<CallAttrs, CreationAttrs> implements CallAttrs {
  declare id: number;
  declare direction: CallDirection;
  declare status: CallStatus;
  declare room: string | null;
  declare participantId: string | null;
  declare participantIdentity: string | null;
  declare sipCallId: string | null;
  declare trunkId: string | null;
  declare fromNumber: string | null;
  declare toNumber: string | null;
  declare region: string | null;
  declare startedAt: Date | null;
  declare answeredAt: Date | null;
  declare endedAt: Date | null;
  declare durationSec: number | null;
  declare waitDurationSec: number | null;
  declare talkDurationSec: number | null;
  declare totalDurationSec: number | null;
  declare roomDurationSec: number | null;
  declare cleanupDurationSec: number | null;
  declare callerDurationSec: number | null;
  declare agentDurationSec: number | null;
  declare disconnectReason: string | null;
  declare error: string | null;
  declare customerRefId: number | null;
  declare customerId: string | null;
  declare customerName: string | null;
  declare customerPhone: string | null;
  declare customerEmail: string | null;
  declare customerCompany: string | null;
  declare agentId: string | null;
  declare agentName: string | null;
  declare queueName: string | null;
  declare campaignName: string | null;
  declare vendorName: string | null;
  declare vendor: unknown | null;
  declare language: string | null;
  declare intent: string | null;
  declare disposition: string | null;
  declare priority: string | null;
  declare sentiment: string | null;
  declare summary: string | null;
  declare notes: string | null;
  declare costTotal: number | null;
  declare currency: string | null;
  declare tags: unknown | null;
  declare flags: unknown | null;
  declare costs: unknown | null;
  declare latency: unknown | null;
  declare quality: unknown | null;
  declare crm: unknown | null;
  declare metadata: unknown | null;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

export function initCall(sequelize: Sequelize): typeof Call {
  Call.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      direction: { type: DataTypes.STRING(8), allowNull: false },
      status: {
        type: DataTypes.STRING(16),
        allowNull: false,
        defaultValue: "created",
      },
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
      waitDurationSec: { type: DataTypes.INTEGER, allowNull: true },
      talkDurationSec: { type: DataTypes.INTEGER, allowNull: true },
      totalDurationSec: { type: DataTypes.INTEGER, allowNull: true },
      roomDurationSec: { type: DataTypes.INTEGER, allowNull: true },
      cleanupDurationSec: { type: DataTypes.INTEGER, allowNull: true },
      callerDurationSec: { type: DataTypes.INTEGER, allowNull: true },
      agentDurationSec: { type: DataTypes.INTEGER, allowNull: true },
      disconnectReason: { type: DataTypes.STRING, allowNull: true },
      error: { type: DataTypes.TEXT, allowNull: true },
      customerRefId: { type: DataTypes.INTEGER, allowNull: true },
      customerId: { type: DataTypes.STRING, allowNull: true },
      customerName: { type: DataTypes.STRING, allowNull: true },
      customerPhone: { type: DataTypes.STRING, allowNull: true },
      customerEmail: { type: DataTypes.STRING, allowNull: true },
      customerCompany: { type: DataTypes.STRING, allowNull: true },
      agentId: { type: DataTypes.STRING, allowNull: true },
      agentName: { type: DataTypes.STRING, allowNull: true },
      queueName: { type: DataTypes.STRING, allowNull: true },
      campaignName: { type: DataTypes.STRING, allowNull: true },
      vendorName: { type: DataTypes.STRING, allowNull: true },
      vendor: { type: DataTypes.JSON, allowNull: true },
      language: { type: DataTypes.STRING, allowNull: true },
      intent: { type: DataTypes.STRING, allowNull: true },
      disposition: { type: DataTypes.STRING, allowNull: true },
      priority: { type: DataTypes.STRING, allowNull: true },
      sentiment: { type: DataTypes.STRING, allowNull: true },
      summary: { type: DataTypes.TEXT, allowNull: true },
      notes: { type: DataTypes.TEXT, allowNull: true },
      costTotal: { type: DataTypes.FLOAT, allowNull: true },
      currency: { type: DataTypes.STRING(8), allowNull: true },
      tags: { type: DataTypes.JSON, allowNull: true },
      flags: { type: DataTypes.JSON, allowNull: true },
      costs: { type: DataTypes.JSON, allowNull: true },
      latency: { type: DataTypes.JSON, allowNull: true },
      quality: { type: DataTypes.JSON, allowNull: true },
      crm: { type: DataTypes.JSON, allowNull: true },
      metadata: { type: DataTypes.JSON, allowNull: true },
    },
    {
      sequelize,
      modelName: "Call", // explicit — survives production minification
      tableName: "calls",
      indexes: [
        { fields: ["direction", "status"] },
        { fields: ["direction", "created_at"] },
        { fields: ["status", "created_at"] },
        { fields: ["room"] },
        { fields: ["sip_call_id"], unique: true },
        { fields: ["trunk_id"] },
        { fields: ["customer_phone"] },
        { fields: ["agent_id"] },
        { fields: ["queue_name"] },
        { fields: ["campaign_name"] },
        { fields: ["priority", "status"] },
        { fields: ["sentiment"] },
        { fields: ["created_at"] },
        { fields: ["started_at"] },
        { fields: ["wait_duration_sec"] },
        { fields: ["talk_duration_sec"] },
        { fields: ["total_duration_sec"] },
        { fields: ["cost_total"] },
        { fields: ["customer_id"] },
        { fields: ["customer_ref_id"] },
      ],
    },
  );
  return Call;
}
