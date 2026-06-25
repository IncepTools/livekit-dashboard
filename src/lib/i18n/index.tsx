"use client"

import { createContext, useContext, useEffect, useState, useCallback } from "react"

import { dictionaries, type MessageTree } from "./messages"
import { isLocale, localeOptions, type Locale } from "./locales"

export { localeOptions }
export type { Locale } from "./locales"

type I18nContextValue = {
  locale: Locale
  dir: "ltr" | "rtl"
  setLocale: (l: Locale) => void
  t: (key: string) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

function getMessage(dictionary: MessageTree, key: string): string | undefined {
  let current: string | MessageTree = dictionary

  for (const part of key.split(".")) {
    if (typeof current === "string") return undefined

    const next: string | MessageTree | undefined = current[part]
    if (next === undefined) return undefined
    current = next
  }

  if (typeof current === "string") return current

  return typeof current._ === "string" ? current._ : undefined
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en")

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("locale") : null
    if (isLocale(saved)) {
      setLocaleState(saved)
    }
  }, [])

  useEffect(() => {
    document.documentElement.setAttribute("dir", "ltr")
    document.documentElement.setAttribute("lang", locale)
  }, [locale])

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l)
    if (typeof window !== "undefined") localStorage.setItem("locale", l)
  }, [])

  const t = useCallback(
    (key: string) => getMessage(dictionaries[locale], key) ?? getMessage(dictionaries.en, key) ?? key,
    [locale],
  )

  const dir = "ltr" as const

  return <I18nContext.Provider value={{ locale, dir, setLocale, t }}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider")
  return ctx
}
