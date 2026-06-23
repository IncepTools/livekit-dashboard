import type { Room } from "livekit-client"

export async function prepareLiveKitSignalPath(room: Room, signalPath?: string | null) {
  if (signalPath !== "v0") return

  try {
    await room.simulateScenario("fail-on-v1-path")
  } catch {
    const engine = room.engine as unknown as { failNextV1Path?: () => void }
    engine.failNextV1Path?.()
  }
}
