"use client"

import { useCallback, useEffect, useRef, useState } from "react"

const POLL_INTERVAL = 5000

/**
 * Fetches a monitoring sub-page endpoint and re-polls every 5s while mounted.
 * Polling stops on unmount (navigating to another tab), so only the active
 * sub-page's endpoint is ever hit. Modeled on `useMetrics`.
 */
export function useMonitoringResource<T>(url: string) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const refetch = useCallback(async () => {
    abortRef.current?.abort()
    abortRef.current = new AbortController()
    const signal = abortRef.current.signal
    try {
      const res = await fetch(url, { signal })
      if (signal.aborted) return
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || `HTTP ${res.status}`)
      }
      const body = (await res.json()) as T
      if (!signal.aborted) {
        setData(body)
        setError(null)
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return
      if (!signal.aborted) setError(err instanceof Error ? err.message : "Failed to fetch")
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }, [url])

  useEffect(() => {
    refetch()
    const interval = setInterval(refetch, POLL_INTERVAL)
    return () => {
      clearInterval(interval)
      abortRef.current?.abort()
    }
  }, [refetch])

  return { data, loading, error, refetch }
}
