export interface Participant {
  id: string
  identity: string
  name: string
  room: string
  role: string
  audio: boolean
  video: boolean
  screen: boolean
  joinedAt: string
  state: string
}
