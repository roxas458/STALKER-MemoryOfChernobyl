import { useEffect, useRef, useState } from 'react'
import { Application, Assets, Container, Graphics, Sprite, type Texture } from 'pixi.js'
import { fire, height, npcIds, npcs, width } from '@moc/world'
import { distance, type NpcId, type Point } from '@moc/shared'
import type { Snapshot } from '@moc/network'
import { tasks } from '@moc/dialogues'
import { figures } from './figure.ts'

type Props = {
  id: string
  frame: Snapshot
  weather: boolean
  covered: boolean
  move: (p: Point) => void
  interact: (npc: NpcId) => void
}

const follow = (x: number, view: number, extent: number) => Math.max(0, Math.min(x - view / 2, extent - view))

export function Field(props: Props) {
  const host = useRef<HTMLDivElement>(null)
  const latest = useRef(props)
  latest.current = props
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const node = host.current!
    let disposed = false
    const app = new Application()
    const tags = new Map<string, HTMLButtonElement>()
    const sprites = new Map<string, Sprite>()
    const world = new Container()
    let ready = false
    let art: ReturnType<typeof figures> | undefined
    async function init() {
      await app.init({
        resizeTo: node,
        autoDensity: true,
        antialias: false,
        failIfMajorPerformanceCaveat: true,
        resolution: Math.min(devicePixelRatio, 1.75),
        preference: ['webgl', 'canvas'],
        background: '#161914',
      })
      if (disposed) {
        app.destroy(true)
        return
      }
      ready = true
      const [surface, field, walk] = await Promise.all([
        Assets.load<Texture>('/art/crossing.webp'),
        Assets.load<Texture>('/art/field.webp'),
        Assets.load<Texture>('/art/walk.webp'),
      ])
      if (disposed) return
      art = figures(field, walk)
      let currentRate = 45
      app.ticker.maxFPS = currentRate
      app.stage.addChild(world)
      world.addChild(new Sprite(surface))
      const ground = world.addChild(new Graphics())
      const people = world.addChild(new Container())
      people.sortableChildren = true
      const air = world.addChild(new Graphics())
      const canvas = app.canvas as HTMLCanvasElement
      canvas.setAttribute('aria-label', 'Переправа')
      node.append(canvas)
      canvas.addEventListener('click', (event) => {
        const { interact, move } = latest.current
        const rect = canvas.getBoundingClientRect()
        const target = {
          x: (event.clientX - rect.left - world.x) / world.scale.x,
          y: (event.clientY - rect.top - world.y) / world.scale.y,
        }
        const npc = npcIds.find(
          (id) => distance({ x: target.x, y: target.y + 16 }, latest.current.frame.positions[id]) < 27,
        )
        if (npc) interact(npc)
        else move(target)
      })
      app.ticker.add((ticker) => {
        const { frame, id, weather, covered } = latest.current
        const fps = covered ? 8 : 45
        if (fps !== currentRate) {
          currentRate = fps
          app.ticker.maxFPS = fps
        }
        const now = performance.now() / 1000
        const scale = Math.max(1.38, app.screen.width / 865, app.screen.height / 615)
        world.scale.set(scale)
        const everyone = [
          ...npcIds.map((id) => ({ id, ...npcs[id], ...frame.positions[id] })),
          ...frame.actors,
        ]
        const factor = 1 - Math.exp(-ticker.deltaMS / 44)
        for (const a of everyone) {
          let sprite = sprites.get(a.id)
          if (!sprite) {
            sprite = new Sprite()
            sprite.position.set(a.x, a.y)
            sprites.set(a.id, people.addChild(sprite))
            const tag = document.createElement('button')
            tag.className = 'tag'
            tag.textContent = a.name
            tag.dataset.actor = a.id
            if (npcIds.includes(a.id as NpcId)) {
              const npc = a.id as NpcId
              tag.classList.add('npc')
              tag.onclick = () => latest.current.interact(npc)
            } else {
              if (a.id === id) tag.classList.add('self')
              tag.disabled = true
            }
            tags.set(a.id, tag)
            node.append(tag)
          }
          sprite.x += (a.x - sprite.x) * factor
          sprite.y += (a.y - sprite.y) * factor
          sprite.zIndex = sprite.y
          art!.draw(sprite, a.portrait, a.angle, a.moving ? Math.floor(now * 10) % 4 : 0)
        }
        const me = sprites.get(id)
        if (!me) return
        const left = follow(me.x, app.screen.width / scale, width)
        const top = follow(me.y, app.screen.height / scale, height)
        world.position.set(-left * scale, -top * scale)
        for (const [key, sprite] of sprites) {
          const tag = tags.get(key)!
          if (!everyone.some((a) => a.id === key)) {
            tag.remove()
            tags.delete(key)
            sprite.destroy()
            sprites.delete(key)
            continue
          }
          const x = (sprite.x - left) * scale,
            y = (sprite.y - top - 45) * scale
          tag.style.transform =
            'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px) translate(-50%,-100%)'
          tag.classList.toggle('target', tasks[frame.stage].npc === key)
        }
        ground.clear()
        for (const s of sprites.values()) {
          ground.ellipse(s.x + 3, s.y, 12, 4.6).fill({ color: 0x100f09, alpha: 0.49 })
          ground.ellipse(s.x, s.y, 7, 2.7).fill({ color: 0x0b0a08, alpha: 0.58 })
        }
        ground.ellipse(me.x, me.y, 14, 6).stroke({ color: 0xf9d16c, width: 1.15, alpha: 0.96 })
        const dest = frame.destination
        if (dest)
          ground.ellipse(dest.x, dest.y, 8 + Math.sin(now * 6) * 2, 4).stroke({ color: 0xfde49c, width: 1.3 })
        air.clear()
        if (!weather) return
        for (let r = 5; r > 0; r--)
          ground
            .circle(fire.x, fire.y - 5, r * (10 + Math.sin(now * 9) * 0.8))
            .fill({ color: 0xff9a22, alpha: 0.045 })
        for (let i = 0; i < 20; i++) {
          const age = (now * 0.73 + i * 0.27) % 1
          air
            .circle(fire.x + Math.sin(7 * age + i) * age * 13, fire.y - 5 - 49 * age, 0.5 + age * 0.48)
            .fill({ color: 0xffc658, alpha: 1 - age })
        }
        for (let i = 0; i < 72; i++) {
          const x = (i * 397 + now * 7) % width,
            y = (i * 163 + now * 10) % height
          air.circle(x, y, 0.9).fill({ color: 0xf8e8bd, alpha: 0.21 })
        }
      })
    }
    void init().catch((error) => {
      if (!disposed) {
        console.error(error)
        setFailed(true)
      }
    })
    return () => {
      disposed = true
      if (ready) app.destroy(true, { children: true })
      for (const tag of tags.values()) tag.remove()
      art?.dispose()
    }
  }, [])
  return (
    <div ref={host} className="field">
      {failed && <div className="waiting">Карта не загрузилась. Обнови страницу.</div>}
    </div>
  )
}
