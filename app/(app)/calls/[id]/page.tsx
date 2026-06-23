import { notFound } from "next/navigation"
import { CallDetailView } from "@/components/calls/call-detail-view"

export default async function CallDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const callId = Number(id)
  if (!Number.isFinite(callId) || callId <= 0) notFound()
  return <CallDetailView callId={callId} />
}
