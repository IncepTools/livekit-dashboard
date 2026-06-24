/**
 * Agent — authenticated dashboard user mapped to a stable LiveKit identity.
 * OAuth providers create/update this row; LiveKit rooms never become the source
 * of truth for agent identity.
 */

import { DataTypes, Model, type Optional, type Sequelize } from "sequelize"

export type AgentStatus = "pending" | "approved" | "suspended" | "unmapped"
export type AgentRole = "agent" | "admin"
// "human" = OAuth dashboard user; "service" = programmatic AI agent with API key.
export type AgentKind = "human" | "service"

export interface AgentAttrs {
  id: number
  uuid: string
  email: string | null
  name: string | null
  image: string | null
  provider: string
  providerAccountId: string | null
  tenantId: string | null
  tenantName: string | null
  status: AgentStatus
  role: AgentRole
  kind: AgentKind
  liveKitIdentity: string
  // API credentials for service agents. apiKeyId is public; the secret is only
  // ever stored as a hash and shown once at creation.
  apiKeyId: string | null
  apiSecretHash: string | null
  lastLoginAt: Date | null
  metadata: unknown | null
}

type CreationAttrs = Optional<
  AgentAttrs,
  | "id"
  | "email"
  | "name"
  | "image"
  | "providerAccountId"
  | "tenantId"
  | "tenantName"
  | "status"
  | "role"
  | "kind"
  | "apiKeyId"
  | "apiSecretHash"
  | "lastLoginAt"
  | "metadata"
>

export class Agent extends Model<AgentAttrs, CreationAttrs> implements AgentAttrs {
  declare id: number
  declare uuid: string
  declare email: string | null
  declare name: string | null
  declare image: string | null
  declare provider: string
  declare providerAccountId: string | null
  declare tenantId: string | null
  declare tenantName: string | null
  declare status: AgentStatus
  declare role: AgentRole
  declare kind: AgentKind
  declare liveKitIdentity: string
  declare apiKeyId: string | null
  declare apiSecretHash: string | null
  declare lastLoginAt: Date | null
  declare metadata: unknown | null
  declare readonly createdAt: Date
  declare readonly updatedAt: Date
}

export function initAgent(sequelize: Sequelize): typeof Agent {
  Agent.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      uuid: { type: DataTypes.STRING, allowNull: false, unique: true },
      email: { type: DataTypes.STRING, allowNull: true, unique: true },
      name: { type: DataTypes.STRING, allowNull: true },
      image: { type: DataTypes.TEXT, allowNull: true },
      provider: { type: DataTypes.STRING, allowNull: false },
      providerAccountId: { type: DataTypes.STRING, allowNull: true },
      tenantId: { type: DataTypes.STRING, allowNull: true },
      tenantName: { type: DataTypes.STRING, allowNull: true },
      status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: "pending" },
      role: { type: DataTypes.STRING(16), allowNull: false, defaultValue: "agent" },
      kind: { type: DataTypes.STRING(16), allowNull: false, defaultValue: "human" },
      liveKitIdentity: { type: DataTypes.STRING, allowNull: false, unique: true },
      apiKeyId: { type: DataTypes.STRING, allowNull: true, unique: true },
      apiSecretHash: { type: DataTypes.STRING, allowNull: true },
      lastLoginAt: { type: DataTypes.DATE, allowNull: true },
      metadata: { type: DataTypes.JSON, allowNull: true },
    },
    {
      sequelize,
      modelName: "Agent",
      tableName: "agents",
      indexes: [
        { fields: ["uuid"], unique: true },
        { fields: ["email"], unique: true },
        { fields: ["provider", "provider_account_id"] },
        { fields: ["tenant_id"] },
        { fields: ["status"] },
        { fields: ["kind"] },
        { fields: ["api_key_id"], unique: true },
        { fields: ["live_kit_identity"], unique: true },
      ],
    },
  )
  return Agent
}
