/**
 * Customer repository — find-or-create by phone, maintain denormalized rollups,
 * resolve+attach the customer for a call, and list customers for the UI.
 *
 * Exposed as the `customersRepo` singleton. `stripCustomerProfileFields` is a
 * stateless helper (used by the calls repo) so it stays a plain export.
 */

import { Op } from "sequelize"
import { db } from "@/lib/db"
import { normalizeDialNumber } from "@/lib/phone-number"
import { str, type JsonRecord } from "@/lib/db/json"
import type { UpsertCallInput } from "@/lib/db/types"
import type { CallDirection } from "@/lib/db/models/call"

export const customerProfileFields = ["customerId", "customerName", "customerPhone", "customerEmail", "customerCompany"] as const

export function stripCustomerProfileFields<T extends Partial<UpsertCallInput>>(patch: T): T {
  const out = { ...patch }
  for (const field of customerProfileFields) delete out[field]
  return out
}

function normalizeCustomerPhone(value: unknown): string | null {
  const phone = str(value)
  if (!phone) return null
  const normalized = normalizeDialNumber(phone)
  return normalized.ok ? normalized.value : phone
}

interface CustomerProfile {
  phone: string
  name?: string | null
  email?: string | null
  company?: string | null
  externalId?: string | null
}

class CustomersRepository {
  /** Find-or-create a customer by phone, filling in any newly-known profile fields. */
  async upsertCustomer(profile: CustomerProfile, opts: { overwrite?: boolean } = {}) {
    if (!profile.phone) return null
    const { Customer } = await db()
    const [row] = await Customer.findOrCreate({
      where: { phone: profile.phone },
      defaults: {
        phone: profile.phone,
        name: profile.name ?? null,
        email: profile.email ?? null,
        company: profile.company ?? null,
        externalId: profile.externalId ?? null,
      } as never,
    })
    // Webhooks fill only blank fields (never clobber); explicit UI edits overwrite.
    const fill: Record<string, unknown> = {}
    const take = (value: string | null | undefined, current: unknown) =>
      Boolean(value) && (opts.overwrite ? value !== current : !current)
    if (take(profile.name, row.get("name"))) fill.name = profile.name
    if (take(profile.email, row.get("email"))) fill.email = profile.email
    if (take(profile.company, row.get("company"))) fill.company = profile.company
    if (take(profile.externalId, row.get("externalId"))) fill.externalId = profile.externalId
    if (Object.keys(fill).length) await row.update(fill as never)
    return row
  }

  /** Recompute a customer's rollups from their calls (one grouped query). */
  async recomputeCustomerStats(customerRefId: number): Promise<void> {
    const { Call, Customer } = await db()
    const seq = Call.sequelize!
    const fn = seq.fn.bind(seq), col = seq.col.bind(seq), lit = seq.literal.bind(seq)
    const agg = (await Call.findOne({
      where: { customerRefId },
      attributes: [
        [fn("COUNT", col("id")), "calls"],
        [fn("SUM", col("cost_total")), "costSum"],
        [fn("SUM", lit("COALESCE(talk_duration_sec, duration_sec)")), "durationSum"],
        [fn("SUM", lit("CASE WHEN direction = 'inbound' THEN 1 ELSE 0 END")), "inbound"],
        [fn("SUM", lit("CASE WHEN direction = 'outbound' THEN 1 ELSE 0 END")), "outbound"],
        [fn("SUM", lit("CASE WHEN sentiment = 'negative' THEN 1 ELSE 0 END")), "negative"],
        [fn("MAX", col("created_at")), "lastCallAt"],
        [fn("MIN", col("created_at")), "firstCallAt"],
      ],
      raw: true,
    })) as unknown as Record<string, unknown> | null
    if (!agg) return
    await Customer.update(
      {
        callCount: Number(agg.calls) || 0,
        costSum: Number(agg.costSum) || 0,
        durationSum: Number(agg.durationSum) || 0,
        inboundCount: Number(agg.inbound) || 0,
        outboundCount: Number(agg.outbound) || 0,
        negativeCount: Number(agg.negative) || 0,
        lastCallAt: agg.lastCallAt ? new Date(agg.lastCallAt as string) : null,
        firstCallAt: agg.firstCallAt ? new Date(agg.firstCallAt as string) : null,
      } as never,
      { where: { id: customerRefId } },
    )
  }

  /** Resolve (and denormalize) the customer for a call from phone + direction. */
  async resolveCustomer(
    patch: Partial<UpsertCallInput> & { direction?: CallDirection; customerRefId?: number },
    rowJson: JsonRecord | null,
    opts: { overwrite?: boolean } = {},
  ): Promise<void> {
    const { Customer } = await db()
    const existingCustomer = rowJson?.customerRefId
      ? await Customer.findByPk(rowJson.customerRefId as number, { raw: true }) as unknown as JsonRecord | null
      : null
    const direction = patch.direction ?? (rowJson?.direction as CallDirection) ?? "inbound"
    const phone = normalizeCustomerPhone(
      patch.customerPhone
      ?? (existingCustomer?.phone as string | null)
      ?? (direction === "inbound" ? (patch.fromNumber ?? (rowJson?.fromNumber as string | null)) : (patch.toNumber ?? (rowJson?.toNumber as string | null)))
      ?? null,
    )
    if (!phone) return
    const customer = await this.upsertCustomer({
      phone,
      name: patch.customerName ?? (existingCustomer?.name as string | null),
      email: patch.customerEmail ?? (existingCustomer?.email as string | null),
      company: patch.customerCompany ?? (existingCustomer?.company as string | null),
      externalId: patch.customerId ?? (existingCustomer?.externalId as string | null),
    }, opts)
    if (customer) {
      patch.customerRefId = customer.get("id") as number
    }
  }

  /**
   * List customers straight from the customers table — rollups are maintained on
   * each call write, so this is a plain indexed read (no GROUP BY over calls).
   */
  async listCustomers(opts: { page?: number; pageSize?: number; q?: string | null; sort?: string | null } = {}) {
    const { Customer } = await db()
    const page = Math.max(1, opts.page ?? 1)
    const pageSize = Math.min(200, Math.max(1, opts.pageSize ?? 50))

    const where: Record<string, unknown> = {}
    if (opts.q) {
      const like = `%${opts.q}%`
      where[Op.or as unknown as string] = [
        { name: { [Op.like]: like } },
        { phone: { [Op.like]: like } },
        { email: { [Op.like]: like } },
        { company: { [Op.like]: like } },
      ]
    }

    const sortCol = opts.sort === "cost" ? "cost_sum" : opts.sort === "calls" ? "call_count" : "last_call_at"
    const { rows, count } = await Customer.findAndCountAll({
      where,
      order: [[sortCol, "DESC"]],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    })

    const toIso = (v: unknown) => (v ? new Date(v as string).toISOString() : null)
    const customers = rows.map((row) => {
      const r = row.toJSON() as unknown as Record<string, unknown>
      return {
        phone: (r.phone as string) ?? null,
        name: (r.name as string) ?? null,
        company: (r.company as string) ?? null,
        email: (r.email as string) ?? null,
        calls: Number(r.callCount) || 0,
        costSum: Number(r.costSum) || 0,
        durationSum: Number(r.durationSum) || 0,
        inbound: Number(r.inboundCount) || 0,
        outbound: Number(r.outboundCount) || 0,
        negative: Number(r.negativeCount) || 0,
        lastCallAt: toIso(r.lastCallAt),
        firstCallAt: toIso(r.firstCallAt),
      }
    })
    return { customers, total: count, page, pageSize, totalPages: Math.max(1, Math.ceil(count / pageSize)) }
  }
}

export const customersRepo = new CustomersRepository()
