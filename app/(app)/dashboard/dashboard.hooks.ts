"use client"

import { useEffect, useState, useCallback, useRef } from "react"
import type { MetricsData } from "./dashboard.types"
import { METRICS_POLLING_INTERVAL } from "./dashboard.constants"

export function useMetrics() {
  const [metrics, setMetrics] = useState<MetricsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const fetchMetrics = useCallback(async () => {
    abortRef.current?.abort()
    abortRef.current = new AbortController()
    const signal = abortRef.current.signal
    try {
      const res = await fetch("/api/metrics", { signal })
      if (signal.aborted) return
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || `HTTP ${res.status}`)
      }
      const data = (await res.json()) as MetricsData
      if (!signal.aborted) {
        setMetrics(data)
        setError(null)
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return
      if (!signal.aborted) setError(err instanceof Error ? err.message : "Failed to fetch metrics")
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchMetrics()
    const interval = setInterval(fetchMetrics, METRICS_POLLING_INTERVAL)
    return () => {
      clearInterval(interval)
      abortRef.current?.abort()
    }
  }, [fetchMetrics])

  return { metrics, loading, error, refetch: fetchMetrics }
}
