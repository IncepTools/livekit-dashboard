/**
 * Repository layer over the Sequelize models. The implementation is split by
 * domain under ./repos/* — each is a singleton class instance. Consumers call
 * methods on the singletons (e.g. `callsRepo.mergeCallData(...)`).
 *
 *   repos/events.ts     eventsRepo     webhook_events
 *   repos/customers.ts  customersRepo  customers + rollups
 *   repos/messages.ts   messagesRepo   transcript messages, recordings, cost rollup
 *   repos/vendor.ts     vendorRepo     vendor_call_data
 *   repos/calls.ts      callsRepo      calls CRUD, list/stats/facets, per-call timeline
 *   repos/agents.ts     agentsRepo     agents
 *
 * Stateless support code lives outside ./repos (it is not a repository):
 *   db/json.ts          pure value/JSON helpers
 *   db/types.ts         shared input/match types (UpsertCallInput, CallFilters)
 *   call-durations.ts   lifecycle-timestamp -> step-duration derivation (handling)
 */

export { eventsRepo, type RecordEventInput, type ListEventsOptions } from "@/lib/db/repos/events"
export { customersRepo } from "@/lib/db/repos/customers"
export { messagesRepo } from "@/lib/db/repos/messages"
export { vendorRepo } from "@/lib/db/repos/vendor"
export { callsRepo } from "@/lib/db/repos/calls"
export { agentsRepo, type AgentRow } from "@/lib/db/repos/agents"
export type { UpsertCallInput, CallFilters } from "@/lib/db/types"
