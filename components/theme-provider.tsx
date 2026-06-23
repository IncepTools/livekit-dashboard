'use client'

import * as React from 'react'
import type {
  Attribute,
  ThemeProviderProps,
  UseThemeProps,
} from 'next-themes'

const DEFAULT_THEMES = ['light', 'dark']
const MEDIA = '(prefers-color-scheme: dark)'

const ThemeContext = React.createContext<UseThemeProps | undefined>(undefined)

function getSystemTheme(): 'light' | 'dark' {
  return window.matchMedia(MEDIA).matches ? 'dark' : 'light'
}

function getStoredTheme(storageKey: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback
  try {
    return localStorage.getItem(storageKey) || fallback
  } catch {
    return fallback
  }
}

function withoutTransitions(nonce?: string) {
  const style = document.createElement('style')
  if (nonce) style.setAttribute('nonce', nonce)
  style.appendChild(
    document.createTextNode(
      '*,*::before,*::after{transition:none!important}',
    ),
  )
  document.head.appendChild(style)
  return () => {
    window.getComputedStyle(document.body)
    setTimeout(() => document.head.removeChild(style), 1)
  }
}

function applyTheme({
  attribute,
  enableColorScheme,
  nonce,
  disableTransitionOnChange,
  resolvedTheme,
  themes,
  value,
}: {
  attribute: Attribute | Attribute[]
  enableColorScheme: boolean
  nonce?: string
  disableTransitionOnChange: boolean
  resolvedTheme: string
  themes: string[]
  value?: Record<string, string>
}) {
  const cleanup = disableTransitionOnChange ? withoutTransitions(nonce) : null
  const attrs = Array.isArray(attribute) ? attribute : [attribute]
  const mappedTheme = value?.[resolvedTheme] ?? resolvedTheme
  const mappedValues = value ? themes.map((theme) => value[theme] ?? theme) : themes

  for (const attr of attrs) {
    if (attr === 'class') {
      document.documentElement.classList.remove(...mappedValues)
      document.documentElement.classList.add(mappedTheme)
    } else {
      document.documentElement.setAttribute(attr, mappedTheme)
    }
  }

  if (enableColorScheme && (resolvedTheme === 'light' || resolvedTheme === 'dark')) {
    document.documentElement.style.colorScheme = resolvedTheme
  }

  cleanup?.()
}

export function ThemeProvider({
  children,
  themes = DEFAULT_THEMES,
  forcedTheme,
  enableSystem = true,
  enableColorScheme = true,
  disableTransitionOnChange = false,
  storageKey = 'theme',
  defaultTheme = enableSystem ? 'system' : 'light',
  attribute = 'data-theme',
  value,
  nonce,
}: ThemeProviderProps) {
  const [theme, setThemeState] = React.useState(() =>
    getStoredTheme(storageKey, defaultTheme),
  )
  const [systemTheme, setSystemTheme] = React.useState<'light' | 'dark' | undefined>(() =>
    typeof window === 'undefined' ? undefined : getSystemTheme(),
  )

  const setTheme = React.useCallback<React.Dispatch<React.SetStateAction<string>>>(
    (action) => {
      setThemeState((current) => {
        const next = typeof action === 'function' ? action(current) : action
        try {
          localStorage.setItem(storageKey, next)
        } catch {
          // ignore storage failures
        }
        return next
      })
    },
    [storageKey],
  )

  React.useEffect(() => {
    if (!enableSystem) return
    const media = window.matchMedia(MEDIA)
    const onChange = () => setSystemTheme(getSystemTheme())
    media.addEventListener('change', onChange)
    onChange()
    return () => media.removeEventListener('change', onChange)
  }, [enableSystem])

  React.useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== storageKey) return
      setThemeState(event.newValue || defaultTheme)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [defaultTheme, storageKey])

  const resolvedTheme = React.useMemo(() => {
    const active = forcedTheme ?? theme
    if (active === 'system' && enableSystem) {
      return systemTheme ?? 'dark'
    }
    return active || defaultTheme
  }, [defaultTheme, enableSystem, forcedTheme, systemTheme, theme])

  React.useEffect(() => {
    applyTheme({
      attribute,
      disableTransitionOnChange,
      enableColorScheme,
      nonce,
      resolvedTheme,
      themes,
      value,
    })
  }, [
    attribute,
    disableTransitionOnChange,
    enableColorScheme,
    nonce,
    resolvedTheme,
    themes,
    value,
  ])

  const context = React.useMemo<UseThemeProps>(
    () => ({
      theme,
      setTheme,
      forcedTheme,
      resolvedTheme,
      themes: enableSystem ? [...themes, 'system'] : themes,
      systemTheme: enableSystem ? systemTheme : undefined,
    }),
    [enableSystem, forcedTheme, resolvedTheme, setTheme, systemTheme, theme, themes],
  )

  return <ThemeContext.Provider value={context}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  return React.useContext(ThemeContext) ?? { setTheme: () => {}, themes: [] }
}
