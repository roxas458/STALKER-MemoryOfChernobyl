import { distance, type Point } from '@moc/shared'
import { width, height } from '@moc/world'

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi))
export class Camera {
  zoom = 1
  scale = 1
  left = 0
  top = 0
  free = false
  private ready = false
  private x = 0
  private y = 0

  resize(w: number, h: number, player: Point, elapsed: number) {
    const base = Math.max(1.12, w / 930, h / 660)
    this.scale = Math.max(w / width, h / height, base * this.zoom)
    if (!this.free) {
      const blend = this.ready ? 1 - Math.exp(-elapsed / 82) : 1
      this.x += (player.x - this.x) * blend
      this.y += (player.y - this.y) * blend
    }
    const halfW = w / this.scale / 2,
      halfH = h / this.scale / 2
    this.x = clamp(this.x, halfW, width - halfW)
    this.y = clamp(this.y, halfH, height - halfH)
    this.left = this.x - halfW
    this.top = this.y - halfH
    this.ready = true
  }
  pan(dx: number, dy: number) {
    this.free = true
    this.x -= dx / this.scale
    this.y -= dy / this.scale
  }
  magnify(factor: number) {
    this.zoom = clamp(this.zoom * factor, 0.48, 2.1)
  }
  follow() {
    this.free = false
  }
  project(x: number, y: number) {
    return { x: this.left + x / this.scale, y: this.top + y / this.scale }
  }
}

// A finger drag pans, a two-finger gesture zooms and a short tap walks. Do not send a walk after a pinch.
export function bindCamera(canvas: HTMLCanvasElement, camera: Camera, walk: (p: Point) => void) {
  const fingers = new Map<number, Point>()
  let initial: Point | undefined
  let moved = false
  let span = 0
  const gap = () => {
    const p = [...fingers.values()]
    return distance(p[0]!, p[1]!)
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.button !== 1) return
    canvas.setPointerCapture(e.pointerId)
    const p = { x: e.clientX, y: e.clientY }
    fingers.set(e.pointerId, p)
    if (fingers.size === 1) {
      initial = p
      moved = e.button !== 0
    }
    if (fingers.size === 2) {
      moved = true
      span = gap()
    }
  })
  canvas.addEventListener('pointermove', (e) => {
    const last = fingers.get(e.pointerId)
    if (!last || !initial) return
    const p = { x: e.clientX, y: e.clientY }
    if (!moved && distance(initial, p) < 6) return
    moved = true
    fingers.set(e.pointerId, p)
    if (fingers.size === 1) camera.pan(p.x - last.x, p.y - last.y)
    if (fingers.size === 2) {
      const next = gap()
      if (span > 5 && next > 5) camera.magnify(next / span)
      span = next
    }
  })
  canvas.addEventListener('pointerup', (e) => {
    if (!fingers.delete(e.pointerId) || moved) return
    const bounds = canvas.getBoundingClientRect()
    walk(camera.project(e.clientX - bounds.left, e.clientY - bounds.top))
  })
  for (const name of ['pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(name, (e) => {
      fingers.delete(e.pointerId)
    })
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      camera.magnify(Math.exp(clamp(-e.deltaY * 0.0016, -0.3, 0.3)))
    },
    { passive: false },
  )
}
