/**
 * Customer — one row per contact, keyed by phone. The source of truth for a
 * caller's profile plus denormalized rollups (call counts, spend, last contact)
 * maintained on each call write, so the Customers page never has to GROUP BY
 * the whole calls table at scale.
 */

import { DataTypes, Model, type Sequelize, type Optional } from "sequelize"

export interface CustomerAttrs {
  id: number
  externalId: string | null
  phone: string
  name: string | null
  email: string | null
  company: string | null
  tags: unknown | null
  notes: string | null
  // Rollups
  callCount: number
  inboundCount: number
  outboundCount: number
  negativeCount: number
  costSum: number
  durationSum: number
  firstCallAt: Date | null
  lastCallAt: Date | null
}

type CreationAttrs = Optional<
  CustomerAttrs,
  | "id" | "externalId" | "name" | "email" | "company" | "tags" | "notes"
  | "callCount" | "inboundCount" | "outboundCount" | "negativeCount"
  | "costSum" | "durationSum" | "firstCallAt" | "lastCallAt"
>

export class Customer extends Model<CustomerAttrs, CreationAttrs> implements CustomerAttrs {
  declare id: number
  declare externalId: string | null
  declare phone: string
  declare name: string | null
  declare email: string | null
  declare company: string | null
  declare tags: unknown | null
  declare notes: string | null
  declare callCount: number
  declare inboundCount: number
  declare outboundCount: number
  declare negativeCount: number
  declare costSum: number
  declare durationSum: number
  declare firstCallAt: Date | null
  declare lastCallAt: Date | null
  declare readonly createdAt: Date
  declare readonly updatedAt: Date
}

export function initCustomer(sequelize: Sequelize): typeof Customer {
  Customer.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      externalId: { type: DataTypes.STRING, allowNull: true },
      phone: { type: DataTypes.STRING, allowNull: false, unique: true },
      name: { type: DataTypes.STRING, allowNull: true },
      email: { type: DataTypes.STRING, allowNull: true },
      company: { type: DataTypes.STRING, allowNull: true },
      tags: { type: DataTypes.JSON, allowNull: true },
      notes: { type: DataTypes.TEXT, allowNull: true },
      callCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      inboundCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      outboundCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      negativeCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      costSum: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 0 },
      durationSum: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      firstCallAt: { type: DataTypes.DATE, allowNull: true },
      lastCallAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      modelName: "Customer",
      tableName: "customers",
      indexes: [
        { fields: ["phone"], unique: true },
        { fields: ["external_id"] },
        { fields: ["company"] },
        { fields: ["last_call_at"] },
        { fields: ["call_count"] },
      ],
    },
  )
  return Customer
}
