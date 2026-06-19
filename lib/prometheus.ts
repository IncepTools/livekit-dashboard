/**
 * Minimal Prometheus text-format parser + helpers for scraping a LiveKit
 * server's /metrics endpoint (exposed when `prometheus_port` is set in the
 * LiveKit config). We only need a handful of values, so this stays small.
 */

export interface PromSample {
  name: string
  labels: Record<string, string>
  value: number
}

export function parsePrometheus(text: string): PromSample[] {
  const out: PromSample[] = []
  for (const raw of text.split("\n")) {
    const line = raw.trim()
    if (!line || line.startsWith("#")) continue

    let name: string
    let labelStr = ""
    let rest: string

    const brace = line.indexOf("{")
    if (brace !== -1) {
      name = line.slice(0, brace)
      const close = line.indexOf("}", brace)
      if (close === -1) continue
      labelStr = line.slice(brace + 1, close)
      rest = line.slice(close + 1).trim()
    } else {
      const sp = line.indexOf(" ")
      if (sp === -1) continue
      name = line.slice(0, sp)
      rest = line.slice(sp + 1).trim()
    }

    const value = Number.parseFloat(rest.split(/\s+/)[0])
    if (Number.isNaN(value)) continue

    const labels: Record<string, string> = {}
    if (labelStr) {
      const re = /([a-zA-Z_][a-zA-Z0-9_]*)="((?:[^"\\]|\\.)*)"/g
      let m: RegExpExecArray | null
      while ((m = re.exec(labelStr))) labels[m[1]] = m[2]
    }

    out.push({ name, labels, value })
  }
  return out
}

export function sumByName(samples: PromSample[], name: string): number | null {
  const xs = samples.filter((s) => s.name === name)
  if (xs.length === 0) return null
  return xs.reduce((acc, s) => acc + s.value, 0)
}

export function firstByName(samples: PromSample[], name: string): number | null {
  const x = samples.find((s) => s.name === name)
  return x ? x.value : null
}

/** Count distinct non-empty values of a label across all samples. */
export function distinctLabelValues(samples: PromSample[], ...labelKeys: string[]): number {
  const set = new Set<string>()
  for (const s of samples) {
    for (const k of labelKeys) {
      if (s.labels[k]) set.add(s.labels[k])
    }
  }
  return set.size
}
