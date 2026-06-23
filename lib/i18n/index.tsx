"use client"

import { createContext, useContext, useEffect, useState, useCallback } from "react"

import { en, hi } from "./messages"

export type Locale = "en" | "hi"

type Dict = Record<string, string>

const dictionaries: Record<Locale, Dict> = { en, hi }

type I18nContextValue = {
  locale: Locale
  dir: "ltr" | "rtl"
  setLocale: (l: Locale) => void
  t: (key: string) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en")

  useEffect(() => {
    const saved = (typeof window !== "undefined" && localStorage.getItem("locale")) as Locale | null
    if (saved && (saved === "en" || saved === "hi")) {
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
    (key: string) => dictionaries[locale][key] ?? dictionaries.en[key] ?? key,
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
