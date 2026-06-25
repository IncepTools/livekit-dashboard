import { RANDOM_IDENTITY_PREFIX } from "./join.constants"

export function generateIdentity(): string {
  return `${RANDOM_IDENTITY_PREFIX}${Math.random().toString(36).slice(2, 8)}`
}
