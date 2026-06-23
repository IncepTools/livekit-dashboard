import { RoomDetailView } from "../partials/room-detail-view"

export default async function RoomDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <RoomDetailView roomId={id} />
}
