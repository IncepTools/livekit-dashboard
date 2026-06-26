/**
 * Call repository — the heart of the schema. One row per SIP call; the
 * `callsRepo` singleton matches/creates/merges call rows (call-level fields +
 * JSON aggregates), resolves the customer, appends transcript/recording
 * children, recomputes denormalized rollups, and serves the Calls list / stats
 * / facets / timeline. Cross-domain work is delegated to customersRepo /
 * messagesRepo; duration derivation to the call-handling layer.
 */

import { Op } from "sequelize"
import { db } from "@/lib/db"
import { summarizeCallCost, currencyOf } from "@/lib/call-crm"
import { phoneMatchVariants } from "@/lib/phone-number"
import { deepMerge, dateMs, mergeArray, num, rec, str, stripUndefined, type JsonRecord } from "@/lib/db/json"
import { applyLifecycleDurations } from "@/lib/call-durations"
import { customersRepo, stripCustomerProfileFields } from "@/lib/db/repos/customers"
import { assembleTranscript, messagesRepo } from "@/lib/db/repos/messages"
import { isOpenStatus, openCallStatuses, type CallFilters, type CallMatch, type UpsertCallInput } from "@/lib/db/types"
import type { CallDirection, CallStatus } from "@/lib/db/models/call"

const jsonMergeFields = ["metadata", "vendor", "costs", "latency", "quality", "crm"] as const
const jsonArrayMergeFields = ["tags", "flags"] as const
// Identity columns are captured once and must not be wiped by a later event that
// arrives without SIP attributes (a common LiveKit timing race). A null/empty
// incoming value for these is treated as "no update", never an overwrite.
const stickyIdentityFields = ["sipCallId", "trunkId", "fromNumber", "toNumber", "participantId", "participantIdentity", "region", "room"] as const

const SORTABLE: Record<string, string> = {
  createdAt: "created_at",
  startedAt: "started_at",
  durationSec: "duration_sec",
  waitDurationSec: "wait_duration_sec",
  talkDurationSec: "talk_duration_sec",
  totalDurationSec: "total_duration_sec",
  costTotal: "cost_total",
}

/** Drop sticky identity fields whose incoming value is empty so a later
 *  attribute-less event cannot wipe a value captured earlier. Mutates `next`. */
function dropEmptyStickyFields(next: Record<string, unknown>, rowJson: JsonRecord): void {
  for (const field of stickyIdentityFields) {
    if (!(field in next)) continue
    const incoming = next[field]
    const isEmpty = incoming === null || incoming === ""
    const existing = rowJson[field]
    const hasExisting = existing !== null && existing !== undefined && existing !== ""
    if (isEmpty && hasExisting) delete next[field]
  }
}

/** Merge only the call-level JSON aggregates + array tags/flags onto the row. */
function mergeCallPatch(rowJson: JsonRecord | null, patch: Partial<UpsertCallInput>): Partial<UpsertCallInput> {
  const next = stripUndefined(patch as Record<string, unknown>) as Partial<UpsertCallInput>
  if (!rowJson) return next
  dropEmptyStickyFields(next as Record<string, unknown>, rowJson)
  for (const field of jsonMergeFields) {
    if (field in next) next[field] = deepMerge(rowJson[field], next[field])
  }
  for (const field of jsonArrayMergeFields) {
    if (field in next) next[field] = mergeArray(rowJson[field], next[field])
  }
  return next
}

function callWithRelations(row: Record<string, unknown>): Record<string, unknown> {
  let out = row
  const customer = rec(row.customer)
  if (Object.keys(customer).length) {
    out = {
      ...out,
      customerRefId: num(customer.id) ?? row.customerRefId ?? null,
      customerId: str(customer.externalId),
      customerName: str(customer.name),
      customerPhone: str(customer.phone),
      customerEmail: str(customer.email),
      customerCompany: str(customer.company),
      customer,
    }
  }
  const agent = rec(row.agent)
  if (Object.keys(agent).length) {
    out = {
      ...out,
      agentName: str(agent.name),
      agent: { uuid: agent.uuid, name: agent.name, email: agent.email, status: agent.status },
    }
  }
  const vendorData = rec(row.vendorData)
  if (Object.keys(vendorData).length) out = { ...out, vendorData }
  return out
}

function timeDistanceMs(call: JsonRecord, target: Date): number {
  const targetMs = target.getTime()
  const values = [call.startedAt, call.endedAt, call.createdAt]
    .map(dateMs)
    .filter((ms): ms is number => ms !== null)
  if (!values.length) return Number.POSITIVE_INFINITY
  return Math.min(...values.map((ms) => Math.abs(ms - targetMs)))
}

function buildCallWhere(opts: CallFilters): Record<string, unknown> {
  const where: Record<string, unknown> = {}
  if (opts.direction && opts.direction !== "all") where.direction = opts.direction
  if (opts.live) where.status = { [Op.in]: openCallStatuses }
  else if (opts.status && opts.status !== "all") where.status = opts.status
  if (opts.priority && opts.priority !== "all") where.priority = opts.priority
  if (opts.sentiment && opts.sentiment !== "all") where.sentiment = opts.sentiment
  if (opts.agent && opts.agent !== "all") where["$agent.name$"] = opts.agent
  if (opts.campaign && opts.campaign !== "all") where.campaignName = opts.campaign
  if (opts.queue && opts.queue !== "all") where.queueName = opts.queue
  const createdAt: Record<symbol, Date> = {}
  if (opts.from) createdAt[Op.gte] = new Date(opts.from * 1000)
  if (opts.to) createdAt[Op.lte] = new Date(opts.to * 1000)
  if (Object.getOwnPropertySymbols(createdAt).length) where.createdAt = createdAt
  if (opts.q) {
    const like = `%${opts.q}%`
    where[Op.or as unknown as string] = [
      { toNumber: { [Op.like]: like } },
      { fromNumber: { [Op.like]: like } },
      { "$customer.name$": { [Op.like]: like } },
      { "$customer.phone$": { [Op.like]: like } },
      { "$customer.email$": { [Op.like]: like } },
      { "$customer.company$": { [Op.like]: like } },
      { "$agent.name$": { [Op.like]: like } },
      { queueName: { [Op.like]: like } },
      { campaignName: { [Op.like]: like } },
      { disposition: { [Op.like]: like } },
      { room: { [Op.like]: like } },
      { sipCallId: { [Op.like]: like } },
      { participantIdentity: { [Op.like]: like } },
    ]
  }
  return where
}

class CallsRepository {
  private async findCallRow(match: CallMatch) {
    const { Call } = await db()
    if (match.id) {
      const byPk = await Call.findByPk(match.id)
      if (byPk) return byPk
    }
    if (match.sipCallId) {
      const byId = await Call.findOne({ where: { sipCallId: match.sipCallId } })
      if (byId) return byId
    }
    if (match.room && match.participantIdentity) {
      return Call.findOne({ where: { room: match.room, participantIdentity: match.participantIdentity }, order: [["created_at", "DESC"]] })
    }
    return null
  }

  async findCallByMatch(match: { sipCallId?: string | null; room?: string | null; participantIdentity?: string | null }) {
    const row = await this.findCallRow(match)
    return row ? (row.toJSON() as unknown as Record<string, unknown>) : null
  }

  async findCallForVendorPhoneTime(input: {
    phone?: string | null
    fromNumber?: string | null
    toNumber?: string | null
    startedAt?: Date | string | null
    endedAt?: Date | string | null
    windowMinutes?: number
  }): Promise<Record<string, unknown> | null> {
    const { Call, Customer } = await db()
    const rawPhone = str(input.phone ?? input.fromNumber ?? input.toNumber)
    if (!rawPhone) return null
    // Match across every stored representation (+91 / 91 / 0 / bare / sip-uri).
    const phones = phoneMatchVariants(rawPhone)
    if (!phones.length) return null
    const targetStartMs = dateMs(input.startedAt)
    const targetEndMs = dateMs(input.endedAt)
    const target = targetStartMs !== null ? new Date(targetStartMs) : targetEndMs !== null ? new Date(targetEndMs) : null
    const windowMs = Math.max(5, input.windowMinutes ?? 45) * 60 * 1000
    const where: Record<string, unknown> = {
      [Op.or as unknown as string]: [
        { fromNumber: { [Op.in]: phones } },
        { toNumber: { [Op.in]: phones } },
        { "$customer.phone$": { [Op.in]: phones } },
      ],
    }
    if (target) {
      const lower = new Date(target.getTime() - windowMs)
      const upper = new Date(target.getTime() + windowMs)
      where[Op.and as unknown as string] = [{
        [Op.or]: [
          { startedAt: { [Op.between]: [lower, upper] } },
          { endedAt: { [Op.between]: [lower, upper] } },
          { createdAt: { [Op.between]: [lower, upper] } },
        ],
      }]
    }
    const candidates = (await Call.findAll({
      where,
      include: [{ model: Customer, as: "customer", required: false }],
      order: [["created_at", "DESC"]],
      limit: target ? 25 : 5,
    })).map((row) => callWithRelations(row.toJSON() as unknown as Record<string, unknown>))
    if (!candidates.length) return null
    if (!target) return candidates[0]
    return candidates.sort((a, b) => timeDistanceMs(a, target) - timeDistanceMs(b, target))[0]
  }

  async findLatestCallByRoom(room: string, opts: { openOnly?: boolean } = {}) {
    const { Call } = await db()
    const where: Record<string, unknown> = { room }
    if (opts.openOnly) where.status = { [Op.in]: openCallStatuses }
    const row = await Call.findOne({
      where,
      order: [["created_at", "DESC"]],
    })
    return row ? (row.toJSON() as unknown as Record<string, unknown>) : null
  }

  async createCall(input: UpsertCallInput) {
    const { Call } = await db()
    const patch = { ...input } as Partial<UpsertCallInput> & { direction: CallDirection; customerRefId?: number }
    await customersRepo.resolveCustomer(patch, null)
    const callFields = stripCustomerProfileFields(patch)
    const createFields = applyLifecycleDurations({
      ...callFields,
      direction: input.direction,
      status: input.status ?? "created",
      startedAt: input.startedAt ?? new Date(),
      costTotal: summarizeCallCost(input.costs, []) ?? null,
      currency: input.costs ? currencyOf(input.costs) : null,
    }, null)
    const row = await Call.create(createFields as never)
    if (patch.customerRefId) await customersRepo.recomputeCustomerStats(patch.customerRefId)
    return (await this.getCallById(row.get("id") as number)) ?? row.toJSON()
  }

  /** Match an existing call by SIP id or room+identity, else create it (lifecycle updates). */
  async upsertCall(match: { sipCallId?: string | null; room?: string | null; participantIdentity?: string | null }, patch: Partial<UpsertCallInput> & { direction?: CallDirection }) {
    const { Call } = await db()
    const row = await this.findCallRow(match)
    const rowJson = row ? (row.toJSON() as unknown as JsonRecord) : null
    const next = { ...patch } as Partial<UpsertCallInput> & { direction?: CallDirection; customerRefId?: number }
    await customersRepo.resolveCustomer(next, rowJson)
    const stripped = stripUndefined(next as Record<string, unknown>)
    if (rowJson) dropEmptyStickyFields(stripped, rowJson)
    const callFields = applyLifecycleDurations(
      stripCustomerProfileFields(stripped as Partial<UpsertCallInput> & { direction?: CallDirection; customerRefId?: number }) as Record<string, unknown>,
      rowJson,
    )

    if (!row) {
      const createFields = applyLifecycleDurations({
        direction: next.direction ?? "inbound",
        status: next.status ?? "active",
        startedAt: next.startedAt ?? new Date(),
        sipCallId: match.sipCallId ?? null,
        room: match.room ?? null,
        participantIdentity: match.participantIdentity ?? null,
        ...callFields,
      }, null)
      const created = await Call.create(createFields as never)
      if (next.customerRefId) await customersRepo.recomputeCustomerStats(next.customerRefId)
      return (await this.getCallById(created.get("id") as number)) ?? created.toJSON()
    }
    const previousRefId = (row.get("customerRefId") as number | null) ?? null
    await row.update(callFields as never)
    const nextRefId = (row.get("customerRefId") as number | null) ?? null
    if (previousRefId && previousRefId !== nextRefId) await customersRepo.recomputeCustomerStats(previousRefId)
    if (nextRefId) await customersRepo.recomputeCustomerStats(nextRefId)
    return (await this.getCallById(row.get("id") as number)) ?? row.toJSON()
  }

  /**
   * Merge a webhook/CRM payload into the normalized schema: upserts the call row
   * (call-level fields + JSON aggregates), the customer, and appends any new
   * transcript messages / recordings, then refreshes denormalized rollups.
   */
  async mergeCallData(
    match: CallMatch,
    patch: Partial<UpsertCallInput> & { direction?: CallDirection },
  ) {
    const { Call } = await db()
    // Pull the children out — they go to their own tables, not the call row.
    const { transcript, recordings, ...callFields } = patch
    const next = callFields as Partial<UpsertCallInput> & { direction?: CallDirection; customerRefId?: number }

    let row = await this.findCallRow(match)
    const rowJson = row ? (row.toJSON() as unknown as JsonRecord) : null
    await customersRepo.resolveCustomer(next, rowJson)
    const merged = applyLifecycleDurations(
      stripCustomerProfileFields(mergeCallPatch(rowJson, next)) as Record<string, unknown>,
      rowJson,
    )

    if (!row) {
      const createFields = applyLifecycleDurations({
        direction: next.direction ?? "inbound",
        status: next.status ?? "active",
        startedAt: next.startedAt ?? new Date(),
        sipCallId: match.sipCallId ?? null,
        room: match.room ?? null,
        participantIdentity: match.participantIdentity ?? null,
        ...merged,
      }, null)
      row = await Call.create(createFields as never)
    } else {
      await row.update(merged as never)
    }

    const callId = row.get("id") as number
    await messagesRepo.persistMessages(callId, transcript)
    await messagesRepo.persistRecordings(callId, recordings)

    const fresh = row.toJSON() as unknown as JsonRecord
    const { costTotal, currency } = await messagesRepo.recomputeCallCostTotal(callId, fresh)
    await row.update({ costTotal, currency } as never)

    const customerRefId = (row.get("customerRefId") as number | null) ?? next.customerRefId ?? null
    if (customerRefId) await customersRepo.recomputeCustomerStats(customerRefId)

    return (await this.getCallById(callId)) ?? row.toJSON()
  }

  /** Load a call and reassemble its transcript + recordings from the child tables. */
  async getCallById(id: number): Promise<Record<string, unknown> | null> {
    const { Call, Customer, CallMessage, CallRecording, Agent, VendorCallData } = await db()
    const row = await Call.findByPk(id, {
      include: [
        { model: Customer, as: "customer", required: false },
        { model: Agent, as: "agent", required: false, attributes: ["uuid", "name", "email", "status"] },
        { model: VendorCallData, as: "vendorData", required: false },
      ],
    })
    if (!row) return null
    const [messages, recordings] = await Promise.all([
      CallMessage.findAll({ where: { callId: id }, order: [["idx", "ASC"], ["id", "ASC"]], raw: true }) as unknown as Promise<Array<Record<string, unknown>>>,
      CallRecording.findAll({ where: { callId: id }, order: [["id", "ASC"]], raw: true }) as unknown as Promise<Array<Record<string, unknown>>>,
    ])
    return {
      ...callWithRelations(row.toJSON() as unknown as Record<string, unknown>),
      transcript: assembleTranscript(messages),
      recordings: recordings.map((r) => ({
        url: r.url, kind: r.kind, mimeType: r.mimeType, durationSec: r.durationSec, sizeBytes: r.sizeBytes, egressId: r.egressId, startedAt: r.startedAt,
      })),
    }
  }

  async updateCallById(id: number, patch: Partial<UpsertCallInput>, _opts: { mergeJson?: boolean } = {}) {
    const { Call } = await db()
    const row = await Call.findByPk(id)
    if (!row) return null
    // Children aren't editable through this path; never write them to the row.
    const { transcript: _t, recordings: _r, ...fields } = patch
    const rowJson = row.toJSON() as unknown as JsonRecord
    const next = stripUndefined(fields as Record<string, unknown>) as Partial<UpsertCallInput> & { customerRefId?: number }
    const previousRefId = (row.get("customerRefId") as number | null) ?? null
    await customersRepo.resolveCustomer(next, rowJson, { overwrite: true })
    const updateFields = applyLifecycleDurations(stripCustomerProfileFields(next) as Record<string, unknown>, rowJson)
    await row.update(updateFields as never)
    const refId = (row.get("customerRefId") as number | null) ?? null
    if (previousRefId && previousRefId !== refId) await customersRepo.recomputeCustomerStats(previousRefId)
    if (refId) await customersRepo.recomputeCustomerStats(refId)
    return this.getCallById(id)
  }

  async listCalls(opts: CallFilters & {
    page?: number
    pageSize?: number
    sort?: string | null
    order?: string | null
  } = {}) {
    const { Call, Customer, Agent } = await db()
    const page = Math.max(1, opts.page ?? 1)
    const pageSize = Math.min(200, Math.max(1, opts.pageSize ?? 50))
    const where = buildCallWhere(opts)
    const sortCol = SORTABLE[opts.sort ?? ""] ?? "created_at"
    const sortDir = (opts.order ?? "DESC").toUpperCase() === "ASC" ? "ASC" : "DESC"
    const sequelize = Call.sequelize!
    const { rows, count } = await Call.findAndCountAll({
      where,
      include: [
        { model: Customer, as: "customer", required: false },
        { model: Agent, as: "agent", required: false, attributes: ["uuid", "name", "email", "status"] },
      ],
      distinct: true,
      order: [[sequelize.literal(`"Call"."${sortCol}"`), sortDir]],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    })
    return {
      calls: rows.map((r) => callWithRelations(r.toJSON() as unknown as Record<string, unknown>)),
      total: count,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(count / pageSize)),
    }
  }

  /** SQL-side aggregates over the current filter set — scales to 100k+ without loading rows. */
  async callStats(opts: CallFilters = {}) {
    const { Call, Customer, Agent } = await db()
    const sequelize = Call.sequelize!
    const where = buildCallWhere(opts)
    const fn = sequelize.fn.bind(sequelize)
    const lit = sequelize.literal.bind(sequelize)
    const include = [
      { model: Customer, as: "customer", required: false, attributes: [] },
      { model: Agent, as: "agent", required: false, attributes: [] },
    ]
    const callStatus = lit('"Call"."status"') as unknown as string
    const callDirection = lit('"Call"."direction"') as unknown as string
    const talkDuration = lit('COALESCE("Call"."talk_duration_sec", "Call"."duration_sec")')

    const [totals, byStatus, byDirection] = await Promise.all([
      Call.findOne({
        where,
        include,
        attributes: [
          [fn("COUNT", lit('"Call"."id"')), "total"],
          [fn("SUM", lit('"Call"."cost_total"')), "costSum"],
          [fn("AVG", talkDuration), "avgDuration"],
          [fn("SUM", talkDuration), "durationSum"],
        ],
        raw: true,
      }) as unknown as Promise<{ total: number; costSum: number | null; avgDuration: number | null; durationSum: number | null }>,
      Call.findAll({
        where,
        include,
        attributes: [[lit('"Call"."status"'), "status"], [fn("COUNT", lit('"Call"."id"')), "c"]],
        group: [callStatus],
        raw: true,
      }) as unknown as Promise<Array<{ status: string; c: number }>>,
      Call.findAll({
        where,
        include,
        attributes: [[lit('"Call"."direction"'), "direction"], [fn("COUNT", lit('"Call"."id"')), "c"]],
        group: [callDirection],
        raw: true,
      }) as unknown as Promise<Array<{ direction: string; c: number }>>,
    ])

    const statusCounts: Record<string, number> = {}
    for (const r of byStatus) statusCounts[r.status] = Number(r.c) || 0
    const directionCounts: Record<string, number> = {}
    for (const r of byDirection) directionCounts[r.direction] = Number(r.c) || 0

    const live = (statusCounts.active ?? 0) + (statusCounts.ringing ?? 0)
    return {
      total: Number(totals?.total) || 0,
      costSum: Number(totals?.costSum) || 0,
      avgDurationSec: Math.round(Number(totals?.avgDuration) || 0),
      durationSumSec: Math.round(Number(totals?.durationSum) || 0),
      live,
      statusCounts,
      directionCounts,
    }
  }

  /**
   * Call volume bucketed over time, split by direction. SQL-side aggregate over
   * the current filter set — `bucketSec` is the bucket width in seconds (e.g.
   * 3600 hourly, 86400 daily). Each point's `t` is the bucket start in epoch ms.
   */
  async callVolumeSeries(opts: CallFilters = {}, bucketSec = 3600) {
    const { Call, Customer, Agent } = await db()
    const sequelize = Call.sequelize!
    const where = buildCallWhere(opts)
    const fn = sequelize.fn.bind(sequelize)
    const lit = sequelize.literal.bind(sequelize)
    const include = [
      { model: Customer, as: "customer", required: false, attributes: [] },
      { model: Agent, as: "agent", required: false, attributes: [] },
    ]
    const width = Math.max(60, Math.floor(bucketSec))
    const epoch = sequelize.getDialect() === "postgres"
      ? `EXTRACT(EPOCH FROM "Call"."created_at")`
      : `CAST(strftime('%s', "Call"."created_at") AS INTEGER)`
    const bucketExpr = `(CAST(FLOOR(${epoch} / ${width}) AS INTEGER) * ${width})`
    const bucketGroup = lit(bucketExpr) as unknown as string
    const directionGroup = lit('"Call"."direction"') as unknown as string

    const rows = (await Call.findAll({
      where,
      include,
      attributes: [
        [lit(bucketExpr), "bucket"],
        [lit('"Call"."direction"'), "direction"],
        [fn("COUNT", lit('"Call"."id"')), "c"],
      ],
      group: [bucketGroup, directionGroup],
      raw: true,
    })) as unknown as Array<{ bucket: number; direction: string; c: number }>

    const byBucket = new Map<number, { t: number; inbound: number; outbound: number; total: number }>()
    for (const r of rows) {
      const bucket = Number(r.bucket)
      if (!Number.isFinite(bucket)) continue
      const t = bucket * 1000
      const entry = byBucket.get(bucket) ?? { t, inbound: 0, outbound: 0, total: 0 }
      const count = Number(r.c) || 0
      if (r.direction === "inbound") entry.inbound += count
      else if (r.direction === "outbound") entry.outbound += count
      entry.total += count
      byBucket.set(bucket, entry)
    }

    const points = [...byBucket.values()].sort((a, b) => a.t - b.t)
    return { bucketSec: width, points }
  }

  /** Distinct values for the calls filter dropdowns. */
  async callFacets() {
    const { Call, Agent } = await db()
    const distinct = async (col: string) => {
      const rows = await Call.findAll({
        attributes: [col],
        where: { [col]: { [Op.ne]: null } },
        group: [col],
        order: [[col, "ASC"]],
        limit: 200,
        raw: true,
      })
      return rows.map((r) => (r as unknown as Record<string, unknown>)[col]).filter((v): v is string => Boolean(v))
    }
    // Agents come from the agents table (the source of truth for the mapping),
    // not from a denormalized call column.
    const agentRows = (await Agent.findAll({
      attributes: ["name"],
      where: { name: { [Op.ne]: null } },
      group: ["name"],
      order: [["name", "ASC"]],
      limit: 200,
      raw: true,
    })) as unknown as Array<{ name: string | null }>
    const [campaigns, queues] = await Promise.all([
      distinct("campaignName"),
      distinct("queueName"),
    ])
    const agents = agentRows.map((r) => r.name).filter((v): v is string => Boolean(v))
    return { agents, campaigns, queues }
  }

  /** Webhook/system events tied to a specific call (by SIP id, room+identity, or call id). */
  async listCallEvents(call: { id: number; sipCallId?: string | null; room?: string | null; participantIdentity?: string | null }, limit = 200) {
    const { WebhookEvent } = await db()
    const requestedLimit = Math.min(1000, Math.max(1, limit))
    const queryLimit = Math.min(5000, Math.max(requestedLimit, requestedLimit * 5))
    const or: Array<Record<string, unknown>> = [{ callId: String(call.id) }]
    if (call.sipCallId) {
      or.push({ sipCallId: call.sipCallId }, { callId: call.sipCallId })
    }
    if (call.room && call.participantIdentity) {
      or.push({ room: call.room, participant: call.participantIdentity })
    }
    if (call.room) {
      or.push({ room: call.room })
    }
    const rows = await WebhookEvent.findAll({
      where: { [Op.or]: or } as Record<string, unknown>,
      order: [["ts", "ASC"], ["created_at", "ASC"]],
      limit: queryLimit,
    })
    const callId = String(call.id)
    const eventBelongsToCall = (event: Record<string, unknown>): boolean => {
      const eventRoom = str(event.room)
      const eventSipCallId = str(event.sipCallId)
      const eventCallId = str(event.callId)

      if (call.room && eventRoom && eventRoom !== call.room) return false
      if (call.sipCallId && eventSipCallId && eventSipCallId !== call.sipCallId) return false

      if (call.room && eventRoom === call.room) return true
      if (call.sipCallId && (eventSipCallId === call.sipCallId || eventCallId === call.sipCallId)) return true

      // Numeric call ids are only safe when the event has no stronger room/SIP
      // identity. SQLite ids can be reused across local dev resets, and old
      // outbound events must not leak into a later inbound call with the same id.
      return eventCallId === callId && !eventRoom && !eventSipCallId
    }

    return rows
      .map((r) => r.toJSON() as unknown as Record<string, unknown>)
      .filter(eventBelongsToCall)
      .slice(0, requestedLimit)
  }

  /** Calls still in progress (created/ringing/active) — used by the poll-based reconciler. */
  async findOpenCalls() {
    const { Call } = await db()
    const rows = await Call.findAll({
      where: { status: { [Op.in]: openCallStatuses } },
      order: [["created_at", "ASC"]],
    })
    return rows.map((r) => r.toJSON())
  }

  /** Mark a call ended/terminal with a computed duration. */
  async markCallEnded(id: number, status: CallStatus, reason?: string, error?: string) {
    const { Call } = await db()
    const row = await Call.findByPk(id)
    if (!row) return
    const answered = row.get("answeredAt") as Date | null
    const endedAt = (row.get("endedAt") as Date | null) || new Date()
    const durationSec = answered
      ? Math.max(0, Math.round((endedAt.getTime() - new Date(answered).getTime()) / 1000))
      : isOpenStatus(row.get("status")) ? 0 : row.get("durationSec")
    const updateFields = applyLifecycleDurations({
      status,
      endedAt,
      durationSec,
      talkDurationSec: durationSec,
      disconnectReason: reason ?? row.get("disconnectReason"),
      error: error ?? row.get("error"),
    }, row.toJSON() as unknown as JsonRecord)
    await row.update(updateFields as never)
  }

  async callsSummary(windowSeconds: number) {
    const { Call } = await db()
    const since = new Date(Date.now() - Math.max(0, windowSeconds) * 1000)
    const [active, finished, recent] = await Promise.all([
      Call.count({ where: { status: "active" } }),
      Call.count({ where: { status: "completed", createdAt: { [Op.gte]: since } } as Record<string, unknown> }),
      Call.findAll({ where: { endedAt: { [Op.ne]: null }, createdAt: { [Op.gte]: since } } as Record<string, unknown>, attributes: ["talkDurationSec", "durationSec"], raw: true }),
    ])
    const durations = (recent as Array<{ talkDurationSec: number | null; durationSec: number | null }>)
      .map((r) => r.talkDurationSec ?? r.durationSec ?? 0)
      .filter((d) => d > 0)
    const avg = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 0
    return { active, finished, avgDurationSec: avg }
  }
}

export const callsRepo = new CallsRepository()
