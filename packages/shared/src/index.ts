export type Point = { x: number; y: number }
export const npcIds = ['guide', 'operator', 'courier', 'watch'] as const
export type NpcId = (typeof npcIds)[number]
export type Faction = 'loner' | 'science' | 'freedom' | 'sky'
export type Stage =
  | 'trail'
  | 'reel'
  | 'decision'
  | 'broadcast'
  | 'archive'
  | 'crew'
  | 'arrival'
  | 'transmitter'
  | 'return'
  | 'complete'
export type Profile = { side?: Faction; id: string; name: string; portrait: number }
export type Actor = Profile & Point & { angle: number; moving: boolean }
export type Save = Profile & Point & { stage: Stage; visits: number }
export type ChatLine = { author: string; text: string; time: number }

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const portraits = [0, 1, 2, 5] as const
export const protocolVersion = 4
export const maxPlayers = 32

export type Positions = Record<NpcId, Point & { angle: number; moving: boolean }>
export type Duty = {
  inventory: string[]
  action: string
  place: string
  until: number
  energy: number
  satiety: number
  travelling: boolean
}
export type Dispatch = { minute: number; npc: NpcId; text: string }
export type Report = {
  minute: number
  duties: Record<NpcId, Duty>
  journal: Dispatch[]
  batteries: number
  deliveries: number
  rounds: number
  transmissions: number
}

export const dayLength = 1440
export function timeOfDay(minute: number) {
  return (
    String(Math.floor((minute % dayLength) / 60)).padStart(2, '0') +
    ':' +
    String(minute % 60).padStart(2, '0')
  )
}
export const dayNumber = (minute: number) => 1 + Math.floor(minute / dayLength)
