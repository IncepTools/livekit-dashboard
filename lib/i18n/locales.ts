export const localeOptions = [
  { code: "en", label: "English", nativeName: "English", shortLabel: "EN" },
  { code: "hi", label: "Hindi", nativeName: "हिन्दी", shortLabel: "HI" },
  { code: "bn", label: "Bengali", nativeName: "বাংলা", shortLabel: "BN" },
  { code: "ta", label: "Tamil", nativeName: "தமிழ்", shortLabel: "TA" },
  { code: "te", label: "Telugu", nativeName: "తెలుగు", shortLabel: "TE" },
  { code: "mr", label: "Marathi", nativeName: "मराठी", shortLabel: "MR" },
  { code: "gu", label: "Gujarati", nativeName: "ગુજરાતી", shortLabel: "GU" },
  { code: "kn", label: "Kannada", nativeName: "ಕನ್ನಡ", shortLabel: "KN" },
  { code: "ml", label: "Malayalam", nativeName: "മലയാളം", shortLabel: "ML" },
  { code: "pa", label: "Punjabi", nativeName: "ਪੰਜਾਬੀ", shortLabel: "PA" },
] as const

export type Locale = (typeof localeOptions)[number]["code"]

const localeCodes = new Set<string>(localeOptions.map((locale) => locale.code))

export function isLocale(value: string | null): value is Locale {
  return Boolean(value && localeCodes.has(value))
}
