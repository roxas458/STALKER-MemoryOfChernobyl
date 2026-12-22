import { route } from '@moc/engine'
import { distance, type Point } from '@moc/shared'
import { npcs } from '@moc/world'

const stop = (name: string, x: number, y: number, angle = 1.5) => ({ name, x, y, angle })
export const stops = {
  camp: { ...npcs.guide, name: 'Костёр' },
  firewood: stop('У поленницы', 510, 483, -2.8),
  bench: stop('Привал', 550, 487, -3),
  radio: { ...npcs.operator, name: 'Радиорубка' },
  mast: stop('Мачта', 1288, 367, -1.7),
  shelter: stop('Бытовка', 1390, 357, -1.5),
  clearing: { ...npcs.courier, name: 'Поляна' },
  truck: stop('Грузовик', 294, 637, 1.67),
  depot: stop('Склад', 438, 298, -1.5),
  supper: stop('У огня', 390, 493, -0.25),
  yard: { ...npcs.watch, name: 'Дорога' },
  west: stop('Западная опора', 746, 507, 0),
  east: stop('Восточная опора', 1152, 514, -3.1),
  ruins: stop('Развалины', 1321, 593, 1.3),
  relay: stop('У вышки', 1216, 392, -0.45),
  lookout: stop('Наблюдательный пост', 698, 357, 0.5),
  bivouac: stop('Край стоянки', 418, 414, 1.1),
} as const
export type Stop = keyof typeof stops

type Trail = { points: Point[]; lengths: number[]; length: number }
const trails = new Map<string, Trail>()

// Only fixed links between named stops enter this cache. All walking uses the player's obstacle graph.
function trail(from: Stop, to: Stop): Trail {
  const key = from + '>' + to
  const known = trails.get(key)
  if (known) return known
  const points = [stops[from], ...route(stops[from], stops[to])]
  if (points.length < 2) throw new Error('Нет маршрута ' + key)
  const lengths = [0]
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1]! + distance(points[i - 1]!, points[i]!))
  const result = { points, lengths, length: lengths.at(-1)! }
  trails.set(key, result)
  return result
}

export function travelTime(from: Stop, to: Stop, speed: number) {
  return from === to ? 0 : Math.ceil((trail(from, to).length * 1000) / speed)
}

export function position(from: Stop, to: Stop, progress: number) {
  if (from === to || progress >= 1) {
    const { x, y, angle } = stops[to]
    return { x, y, angle, moving: false }
  }
  const { points, lengths, length } = trail(from, to)
  const d = progress * length
  let left = 0,
    right = points.length - 1
  while (right > left + 1) {
    const mid = (left + right) >> 1
    if (lengths[mid]! <= d) left = mid
    else right = mid
  }
  const a = points[left]!,
    b = points[right]!
  const t = (d - lengths[left]!) / (lengths[right]! - lengths[left]!)
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angle: Math.atan2(b.y - a.y, b.x - a.x),
    moving: true,
  }
}
