export interface CustomerRow {
  phone: string | null
  name: string | null
  company: string | null
  email: string | null
  calls: number
  costSum: number
  durationSum: number
  inbound: number
  outbound: number
  negative: number
  lastCallAt: string | null
  firstCallAt: string | null
}
