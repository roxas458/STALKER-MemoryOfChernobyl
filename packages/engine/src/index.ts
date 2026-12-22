import { distance, type Actor, type Point, type Save } from '@moc/shared'
import { walkable } from '@moc/world'
import { route } from './path.ts'
export { route }

export const tickMs = 50
export const speed = 103
export class Walker {
  actor: Actor
  destination?: Point
  private path: Point[] = []
  private speed: number
  private axis = { x: 0, y: 0 }
  private until = 0

  constructor(save: Save, swift = false) {
    this.speed = swift ? speed * 1.12 : speed
    const { id, name, portrait, x, y } = save
    this.actor = { id, name, portrait, side: save.side, x, y, angle: 1.5, moving: false }
  }

  steer(x = 0, y = 0, now = 0) {
    this.path = []
    this.destination = undefined
    this.axis = { x, y }
    this.until = now + 500
  }

  walkTo(p: Point) {
    this.steer()
    this.path = route(this.actor, p)
    if (this.path.length) this.destination = p
    return !!this.destination
  }

  tick(now: number) {
    const a = this.actor
    const target = this.path[0]
    const axis = target ? { x: target.x - a.x, y: target.y - a.y } : this.axis
    const length = Math.hypot(axis.x, axis.y)
    a.moving = false
    if (!target && now > this.until) return
    if (target && length < 0.01) {
      this.advance()
      return
    }
    if (!length) return
    const step = Math.min((this.speed * tickMs) / 1000, target ? length : Infinity)
    const x = a.x + (axis.x * step) / length
    const y = a.y + (axis.y * step) / length
    const start = { x: a.x, y: a.y }
    if (walkable({ x, y })) {
      a.x = x
      a.y = y
    } else if (walkable({ x, y: a.y })) a.x = x
    else if (walkable({ x: a.x, y })) a.y = y
    a.moving = distance(start, a) > 0.001
    if (a.moving) a.angle = Math.atan2(a.y - start.y, a.x - start.x)
    if (target && distance(a, target) < 0.01) this.advance()
    else if (target && !a.moving) this.steer()
  }

  private advance() {
    this.path.shift()
    if (!this.path.length) this.destination = undefined
  }
}
