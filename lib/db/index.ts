/**
 * Relational store bootstrap: registers Sequelize models and ensures the
 * schema exists. initDb() is idempotent and safe to call from request paths
 * and the boot instrumentation hook.
 */

import { DataTypes, type Model, type ModelStatic } from "sequelize"
import { getSequelize } from "./sequelize"
import { initWebhookEvent, WebhookEvent } from "./models/webhook-event"
import { initCall, Call } from "./models/call"
import { initCustomer, Customer } from "./models/customer"
import { initCallMessage, CallMessage } from "./models/call-message"
import { initCallRecording, CallRecording } from "./models/call-recording"
import { initAgent, Agent } from "./models/agent"

export { WebhookEvent } from "./models/webhook-event"
export { Call } from "./models/call"
export { Customer } from "./models/customer"
export { CallMessage } from "./models/call-message"
export { CallRecording } from "./models/call-recording"
export { Agent } from "./models/agent"
export type { EventSource, EventLevel } from "./models/webhook-event"
export type { CallDirection, CallStatus } from "./models/call"
export type { AgentRole, AgentStatus, AgentKind } from "./models/agent"

let ready: Promise<void> | null = null

function tableName(model: ModelStatic<Model>): string {
  const t = model.getTableName()
  return typeof t === "string" ? t : t.tableName
}

async function ensureColumns(model: ModelStatic<Model>): Promise<void> {
  const sequelize = getSequelize()
  const qi = sequelize.getQueryInterface()
  const name = tableName(model)
  const existing = await qi.describeTable(name)
  const attrs = model.getAttributes() as Record<string, { field?: string; fieldName?: string }>

  for (const attr of Object.values(attrs)) {
    const field = attr.field || attr.fieldName
    if (!field || existing[field]) continue
    await qi.addColumn(name, field, attr as never)
  }
}

async function syncModel(model: ModelStatic<Model>): Promise<void> {
  try {
    await model.sync()
  } catch (err) {
    await ensureColumns(model)
    await model.sync()
  }
  await ensureColumns(model)
}

export function initDb(): Promise<void> {
  if (ready) return ready
  ready = (async () => {
    const sequelize = getSequelize()
    initWebhookEvent(sequelize)
    initCall(sequelize)
    initCustomer(sequelize)
    initCallMessage(sequelize)
    initCallRecording(sequelize)
    initAgent(sequelize)

    // Relations (FK columns are plain integers; we keep constraints: false so
    // sync order and SQLite stay simple, and join manually in the repo).
    Customer.hasMany(Call, { foreignKey: "customerRefId", constraints: false })
    Call.belongsTo(Customer, { foreignKey: "customerRefId", as: "customer", constraints: false })
    Call.hasMany(CallMessage, { foreignKey: "callId", constraints: false })
    CallMessage.belongsTo(Call, { foreignKey: "callId", constraints: false })
    Call.hasMany(CallRecording, { foreignKey: "callId", constraints: false })
    CallRecording.belongsTo(Call, { foreignKey: "callId", constraints: false })
    // Calls reference agents by the stable uuid; the display name is resolved by
    // join (never duplicated onto the call).
    Agent.hasMany(Call, { foreignKey: "agentId", sourceKey: "uuid", constraints: false })
    Call.belongsTo(Agent, { foreignKey: "agentId", targetKey: "uuid", as: "agent", constraints: false })

    await sequelize.authenticate()
    // Sync each model explicitly (CREATE TABLE IF NOT EXISTS). We avoid both
    // alter:true (unreliable on SQLite) and sequelize.sync() (iterates the
    // model map by name, which production minification mangles).
    await syncModel(WebhookEvent)
    await syncModel(Agent)
    // agents.email became nullable (auto-created mapping rows have no email).
    // Relax the constraint on tables created before this change. Best-effort:
    // a fresh table is already nullable, and SQLite may not support the alter.
    try {
      await sequelize.getQueryInterface().changeColumn("agents", "email", {
        type: DataTypes.STRING,
        allowNull: true,
      })
    } catch {
      // ignore — column is already nullable or the dialect can't alter it
    }
    await syncModel(Customer)
    await syncModel(Call)
    await syncModel(CallMessage)
    await syncModel(CallRecording)
  })().catch((err) => {
    // Don't cache a rejected init — allow the next request to retry.
    ready = null
    throw err
  })
  return ready
}

/** Await schema readiness, returning the models. */
export async function db() {
  await initDb()
  return { WebhookEvent, Call, Customer, CallMessage, CallRecording, Agent }
}
