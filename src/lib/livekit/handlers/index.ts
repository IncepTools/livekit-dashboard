/**
 * Entry point the webhook route calls: parse the raw LiveKit event into a
 * context, pick the handler for the participant kind, and run it.
 *
 * A given LiveKit transport event has a fixed `isSip`, so exactly one handler
 * class processes it — SIP (telephony leg) or agent (browser / AI agent and
 * room-level events).
 */

import type { WebhookEvent } from "livekit-server-sdk"
import { LiveKitWebhookContext } from "@/lib/livekit/context"
import { BaseCallWebhookHandler } from "@/lib/livekit/handlers/base"
import { SipCallHandler } from "@/lib/livekit/handlers/sip"
import { AgentCallHandler } from "@/lib/livekit/handlers/agent"

export function createCallWebhookHandler(ctx: LiveKitWebhookContext): BaseCallWebhookHandler {
  return ctx.isSip ? new SipCallHandler(ctx) : new AgentCallHandler(ctx)
}

export async function handleLiveKitWebhook(ev: WebhookEvent): Promise<void> {
  const ctx = new LiveKitWebhookContext(ev)
  await createCallWebhookHandler(ctx).process()
}

export { LiveKitWebhookContext } from "@/lib/livekit/context"
export { BaseCallWebhookHandler } from "@/lib/livekit/handlers/base"
export { SipCallHandler } from "@/lib/livekit/handlers/sip"
export { AgentCallHandler } from "@/lib/livekit/handlers/agent"
