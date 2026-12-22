import { npcIds, distance, type NpcId, type Point } from '@moc/shared'

// Coordinates are ground contacts (the feet), in pixels of the unscaled field painting.
export const width = 1536
export const height = 1024
export const fire = { x: 455, y: 479 }
export const spawns = [
  { x: 528, y: 532 },
  { x: 595, y: 479 },
  { x: 580, y: 531 },
  { x: 488, y: 541 },
]
export const talkRange = 108
export const npcs = {
  guide: { x: 535, y: 450, name: 'Маяк', role: 'Проводник', portrait: 3, angle: 1.6 },
  operator: { x: 1360, y: 371, name: 'Ива', role: 'Радистка', portrait: 4, angle: 2.45 },
  courier: { x: 362, y: 545, name: 'Шорох', role: 'Курьер', portrait: 1, angle: -1.45 },
  watch: { x: 668, y: 465, name: 'Клён', role: 'Дозорный', portrait: 2, angle: 0 },
} satisfies Record<NpcId, Point & { name: string; role: string; portrait: number; angle: number }>

export { npcIds }
export function nearby(position: Point, residents: Record<NpcId, Point> = npcs, preferred?: NpcId) {
  // At crowded stops keep the active quest reachable, then choose the nearest speaker.
  if (preferred && distance(residents[preferred], position) <= talkRange) return preferred
  let nearest: NpcId | undefined
  let best = talkRange
  for (const id of npcIds) {
    const d = distance(residents[id], position)
    if (d <= best) {
      nearest = id
      best = d
    }
  }
  return nearest
}

type Rect = readonly [number, number, number, number]
const barriers: Rect[] = [
  // Water and trusses. The bridge deck is the only walkable connection.
  [822, 0, 1104, 485],
  [822, 530, 1104, height],
  [740, 0, 830, 323],
  [792, 320, 843, 457],
  [755, 781, 838, height],
  // Depot, fence, truck and southern tree line
  [247, 0, 642, 271],
  [338, 254, 406, 290],
  [637, 0, 748, 252],
  [661, 248, 743, 286],
  [65, 0, 206, 334],
  [182, 0, 250, 245],
  [153, 667, 356, 778],
  [221, 762, 320, 821],
  [0, 600, 149, 997],
  [381, 850, 790, 1024],
  [0, 845, 213, 1024],
  // Relay enclosure and derelict storehouse
  [1166, 0, 1490, 339],
  [1095, 0, 1170, 272],
  [1190, 637, 1475, 864],
  [1456, 580, 1536, 867],
  [1112, 882, 1536, 1024],
  [1434, 0, 1536, 396],
]

export function walkable({ x, y }: Point) {
  if (!(x > 64 && y > 114 && x < width - 49 && y < height - 90)) return false
  if (distance({ x, y }, fire) < 33) return false
  return !barriers.some(([left, top, right, bottom]) => x >= left && x <= right && y >= top && y <= bottom)
}
