import type { Point } from '@moc/shared'
import { height, width, walkable } from '@moc/world'

const cell = 12
const cols = Math.ceil(width / cell)
const size = cols * Math.ceil(height / cell)
const point = (i: number) => ({ x: ((i % cols) + 0.5) * cell, y: (Math.floor(i / cols) + 0.5) * cell })
const passable = Uint8Array.from({ length: size }, (_, i) => +walkable(point(i)))

function tile(p: Point) {
  const i = Math.floor(p.y / cell) * cols + Math.floor(p.x / cell)
  return [i, i - 1, i + 1, i - cols, i + cols, i - cols - 1, i + cols + 1, i - cols + 1, i + cols - 1].find(
    (j) => passable[j],
  )
}

// Bounded breadth-first search. Diagonal steps cannot cut across blocked corners.
export function route(start: Point, finish: Point): Point[] {
  if (!walkable(start) || !walkable(finish)) return []
  const from = tile(start),
    to = tile(finish)
  if (from === undefined || to === undefined) return []
  const previous = new Int32Array(size).fill(-1)
  const queue = new Int32Array(size)
  previous[from] = from
  queue[0] = from
  let length = 1
  for (let cursor = 0; cursor < length; cursor++) {
    const current = queue[cursor]!
    if (current === to) {
      const result = [finish]
      for (let i = to; i !== from; i = previous[i]!) result.push(point(i))
      return result.reverse()
    }
    for (const dy of [-cols, 0, cols]) {
      if (!passable[current + dy]) continue
      for (const dx of [-1, 0, 1]) {
        const next = current + dx + dy
        if (!passable[current + dx] || !passable[next] || previous[next] !== -1) continue
        queue[length++] = next
        previous[next] = current
      }
    }
  }
  return []
}
