'use client'

import { useEffect, useState, useCallback, useRef } from 'react'

export interface MetricPoint {
  t: number
  value: number
}

export interface MetricsData {
  region: string
  updatedAt: number | null
  logs: { info1h: number; warn1h: number; error1h: number }
  sip: { inbound: number; outbound: number; rules: number }
  calls: { active: number; finished: number; avgDurationSec: number; joins1h: number; leaves1h: number }
  live: {
    rooms: number
    activeRooms: number
    participants: number
    publishers: number
    recordings: number
  }
  host: {
    prometheusConfigured: boolean
    cpu: number | null
    memBytes: number | null
    goroutines: number | null
    uptimeSeconds: number | null
    nodes: number | null
    fds?: number | null
  }
  charts: {
    participants: MetricPoint[]
    cpu: MetricPoint[]
    mem: MetricPoint[]
    roomsActive: MetricPoint[]
    netRx: MetricPoint[]
    netTx: MetricPoint[]
    pktDrop: MetricPoint[]
  }
}

const POLLING_INTERVAL = 5000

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
      const res = await fetch('/api/metrics', { signal })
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
      if (err instanceof DOMException && err.name === 'AbortError') return
      if (!signal.aborted) setError(err instanceof Error ? err.message : 'Failed to fetch metrics')
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchMetrics()
    const interval = setInterval(fetchMetrics, POLLING_INTERVAL)
    return () => {
      clearInterval(interval)
      abortRef.current?.abort()
    }
  }, [fetchMetrics])

  return { metrics, loading, error, refetch: fetchMetrics }
}
