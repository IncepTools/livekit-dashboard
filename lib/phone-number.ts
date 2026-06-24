export interface NormalizedPhone {
  ok: true
  value: string
}

export interface PhoneValidationError {
  ok: false
  error: string
}

export type PhoneValidationResult = NormalizedPhone | PhoneValidationError

function cleanPhoneInput(value: string) {
  return value.trim().replace(/[()\s-]/g, "")
}

function isIndianMobile(value: string) {
  return /^[6-9]\d{9}$/.test(value)
}

/**
 * Pull the dialable user-part out of a raw value, a SIP/tel URI, or a trunked
 * address — e.g. `sip:+918708504000@trunk-1;transport=udp`, `<tel:08708504000>`,
 * or `"Name" <918708504000@host>` all yield the bare number portion.
 */
export function extractDialUserPart(input: string): string {
  const trimmed = input.trim().replace(/^["']|["']$/g, "")
  const angled = trimmed.match(/<([^>]+)>/)
  const inner = angled ? angled[1] : trimmed
  const uri = inner.match(/^(?:sips?|tel):([^@;?>]+)/i)
  const core = uri ? uri[1] : inner
  return core.split("@")[0].trim()
}

/**
 * Every plausible stored representation of a phone number, used to match a
 * vendor/webhook value against call rows that may hold it in +91 / 91 / 0 /
 * bare-10-digit / SIP-URI form. India-centric, mirroring normalizeDialNumber.
 */
export function phoneMatchVariants(input: string): string[] {
  const raw = input.trim()
  if (!raw) return []
  const userPart = extractDialUserPart(raw)
  const hasPlus = userPart.startsWith("+")
  const digits = userPart.replace(/\D/g, "")
  const variants = new Set<string>([raw, userPart])
  if (digits) variants.add(digits)
  if (hasPlus && digits) variants.add(`+${digits}`)
  let national = digits
  if (national.length > 10 && national.startsWith("91")) national = national.slice(2)
  else if (national.length === 11 && national.startsWith("0")) national = national.slice(1)
  if (/^[6-9]\d{9}$/.test(national)) {
    variants.add(national)
    variants.add(`0${national}`)
    variants.add(`91${national}`)
    variants.add(`+91${national}`)
  }
  return Array.from(variants).filter(Boolean)
}

export function normalizeDialNumber(input: string): PhoneValidationResult {
  const cleaned = cleanPhoneInput(extractDialUserPart(input))
  if (!cleaned) return { ok: false, error: "Enter a number to dial" }

  if (/^\+91[6-9]\d{9}$/.test(cleaned)) return { ok: true, value: cleaned }

  const digits = cleaned.replace(/^\+/, "")
  if (isIndianMobile(digits)) return { ok: true, value: `+91${digits}` }
  if (/^0[6-9]\d{9}$/.test(digits)) return { ok: true, value: `+91${digits.slice(1)}` }
  if (/^91[6-9]\d{9}$/.test(digits)) return { ok: true, value: `+${digits}` }

  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) return { ok: true, value: cleaned }

  return {
    ok: false,
    error: "Use a valid phone number. For India enter 10 digits; it will dial as +91XXXXXXXXXX.",
  }
}
