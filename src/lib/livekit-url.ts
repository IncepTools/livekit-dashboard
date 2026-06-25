export function cleanLiveKitUrl(url?: string | null): string | undefined {
  const value = url?.trim()
  if (!value) return undefined
  return value.replace(/\/+$/, "")
}

export function toHttpLiveKitUrl(url?: string | null): string | undefined {
  const value = cleanLiveKitUrl(url)
  if (!value) return undefined

  try {
    const parsed = new URL(value)
    if (parsed.protocol === "ws:") parsed.protocol = "http:"
    if (parsed.protocol === "wss:") parsed.protocol = "https:"
    return cleanLiveKitUrl(parsed.toString())
  } catch {
    return value.replace(/^ws/i, "http")
  }
}

export function toWebsocketLiveKitUrl(url?: string | null): string | undefined {
  const value = cleanLiveKitUrl(url)
  if (!value) return undefined

  try {
    const parsed = new URL(value)
    if (parsed.protocol === "http:") parsed.protocol = "ws:"
    if (parsed.protocol === "https:") parsed.protocol = "wss:"
    return cleanLiveKitUrl(parsed.toString())
  } catch {
    return value.replace(/^http/i, "ws")
  }
}
