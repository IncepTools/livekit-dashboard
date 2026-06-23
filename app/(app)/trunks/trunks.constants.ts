export const MAX_VISIBLE_NUMBERS = 3

// Transport values are SIP protocol tokens (data, not translated). Their
// human-readable labels are resolved at the call site via t().
export const TRANSPORT_OPTIONS = ["auto", "udp", "tcp", "tls"] as const

export type TransportValue = (typeof TRANSPORT_OPTIONS)[number]

// Dispatch rule type values are API tokens. Labels resolved via t() at use.
export const RULE_TYPE_OPTIONS = ["direct", "individual"] as const

export type RuleTypeValue = (typeof RULE_TYPE_OPTIONS)[number]
