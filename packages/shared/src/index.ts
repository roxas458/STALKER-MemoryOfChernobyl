export type Point = { x: number; y: number }
export type NpcId = 'guide' | 'operator'
export type Stage = 'arrival' | 'transmitter' | 'return' | 'complete'
export type Profile = { id: string; name: string; portrait: number }
export type Actor = Profile & Point & { angle: number; moving: boolean }
export type Save = Profile & Point & { stage: Stage; visits: number }
export type ChatLine = { author: string; text: string; time: number }

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const portraits = [0, 1, 2, 5] as const
export const protocolVersion = 2
export const maxPlayers = 32
