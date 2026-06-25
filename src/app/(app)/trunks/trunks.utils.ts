export function fmtDate(iso: string | null): string {
  if (!iso) return "—"
  return new Date(iso).toLocaleString()
}

// Pretty-print E.164-ish phone numbers; falls back to the raw string for
// anything that isn't a clean +<digits> number (e.g. SIP URIs, wildcards).
export function formatPhone(raw: string): string {
  const v = raw.trim()
  const m = v.match(/^\+(\d{1,3})(\d{6,12})$/)
  if (!m) return v
  const [, cc, rest] = m
  // US/Canada: +1 (415) 555-0100
  if (cc === "1" && rest.length === 10) {
    return `+1 (${rest.slice(0, 3)}) ${rest.slice(3, 6)}-${rest.slice(6)}`
  }
  // Generic: group the subscriber number in blocks of 3 from the right.
  const groups: string[] = []
  let s = rest
  while (s.length > 3) {
    groups.unshift(s.slice(-3))
    s = s.slice(0, -3)
  }
  groups.unshift(s)
  return `+${cc} ${groups.join(" ")}`
}
