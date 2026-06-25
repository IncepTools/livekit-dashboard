export const initials = (n: string) =>
  n.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()

export const formatJoinedAt = (joinedAt: string, t: (key: string) => string) => {
  const date = new Date(joinedAt)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)

  if (diffMins < 1) return t("users.time.justNow")
  if (diffMins < 60) return `${diffMins}${t("users.time.minutesAgo")}`
  const diffHours = Math.floor(diffMins / 60)
  if (diffHours < 24) return `${diffHours}${t("users.time.hoursAgo")}`
  return date.toLocaleDateString()
}
