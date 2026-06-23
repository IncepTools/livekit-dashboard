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

export function normalizeDialNumber(input: string): PhoneValidationResult {
  const cleaned = cleanPhoneInput(input)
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
