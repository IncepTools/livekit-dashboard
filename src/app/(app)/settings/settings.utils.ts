export function getOrigin(): string {
  return typeof window !== "undefined" ? window.location.origin : ""
}

export function buildWebhookUrl(path: string): string {
  return `${getOrigin()}${path}`
}
