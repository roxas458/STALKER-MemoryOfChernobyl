import { useEffect, useRef, useState } from 'react'
import { Application, Assets, Container, Graphics, Sprite, type Texture } from 'pixi.js'
import { Crosshair, Minus, Plus, Users } from 'lucide-react'
import { fallen, fallenIds } from '@moc/inventory'
import { affiliation, factions, mutual, type Origin } from '@moc/characters'
import { fire, height, npcIds, npcs, width } from '@moc/world'
import { type Point, type Report } from '@moc/shared'
import type { Snapshot } from '@moc/network'
import { tasks } from '@moc/dialogues'
import { bindCamera, Camera } from './camera.ts'
import './map.css'

type Props = {
  id: string
  frame: Snapshot
  report: Report
  origin: Origin
  weather: boolean
  covered: boolean
  health: number
  selected?: string
  center: number
  move: (p: Point) => void
  select: (id: string) => void
}
type Marker = Point & { node: HTMLButtonElement }
export function Field(props: Props) {
  const host = useRef<HTMLDivElement>(null)
  const latest = useRef(props)
  latest.current = props
  const [failed, setFailed] = useState(false)
  const [camera] = useState(() => new Camera())
  const [free, release] = useState(false)
  const [colors, paint] = useState(props.origin.colors)
  const tint = useRef(colors)
  tint.current = colors
  useEffect(() => {
    camera.follow()
  }, [props.center, camera])
  useEffect(() => {
    const node = host.current!
    let disposed = false,
      ready = false
    const app = new Application()
    const dots = new Map<string, Marker>()
    const remains = fallenIds.map((id) => {
      const tag = document.createElement('button')
      tag.className = 'fallen'
      tag.textContent = '†'
      tag.title = 'Обыскать · ' + fallen[id].name
      tag.setAttribute('aria-label', tag.title)
      tag.dataset.fallen = id
      tag.onclick = () => latest.current.select(id)
      node.append(tag)
      return { tag, place: fallen[id] }
    })
    async function init() {
      await app.init({
        resizeTo: node,
        autoDensity: true,
        antialias: true,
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
      const surface = await Assets.load<Texture>('/art/crossing.webp')
      if (disposed) return
      const world = app.stage.addChild(new Container())
      world.addChild(new Sprite(surface))
      const ground = world.addChild(new Graphics())
      const canvas = app.canvas as HTMLCanvasElement
      canvas.setAttribute('aria-label', 'Переправа')
      node.prepend(canvas)
      bindCamera(canvas, camera, (p) => latest.current.move(p))
      let detached = false
      let previous = 0
      app.ticker.add((ticker) => {
        const { id, frame, report, selected, origin, weather, covered, health } = latest.current
        const fps = covered ? 8 : 45
        if (previous !== fps) {
          app.ticker.maxFPS = fps
          previous = fps
        }
        const now = performance.now() / 1000
        const me = frame.actors.find((a) => a.id === id)
        if (!me) return
        const { width: w, height: h } = app.screen
        camera.resize(w, h, me, ticker.deltaMS)
        if (detached !== camera.free) {
          detached = camera.free
          release(detached)
        }
        const { left, top, scale } = camera
        if (origin.fog)
          node.style.setProperty(
            '--view',
            Math.round(325 * scale) +
              'px at ' +
              Math.round((me.x - left) * scale) +
              'px ' +
              Math.round((me.y - top) * scale) +
              'px',
          )
        world.scale.set(scale)
        world.position.set(-left * scale, -top * scale)
        for (const { tag, place } of remains) {
          const x = (place.x - left) * scale,
            y = (place.y - top) * scale
          tag.hidden = x < 0 || x > w || y < 0 || y > h || Math.hypot(me.x - place.x, me.y - place.y) > 330
          tag.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)'
        }
        const all = [
          ...npcIds.map((n) => ({ id: n, name: npcs[n].name, side: affiliation[n], ...frame.positions[n] })),
          ...frame.actors,
        ]
        const factor = 1 - Math.exp(-ticker.deltaMS / 44)
        const seen = new Set<string>()
        for (const actor of all) {
          seen.add(actor.id)
          const npc = npcIds.find((n) => n === actor.id)
          const self = actor.id === id
          let dot = dots.get(actor.id)
          if (!dot) {
            const tag = document.createElement('button')
            tag.className = 'tag ' + (npc ? 'npc' : self ? 'self' : 'peer')
            tag.dataset.actor = actor.id
            tag.setAttribute('aria-label', actor.name)
            const mark = document.createElement('i')
            const label = document.createElement('span')
            label.textContent = actor.name
            tag.append(mark, label)
            tag.onclick = () => latest.current.select(actor.id)
            dot = { x: actor.x, y: actor.y, node: tag }
            dots.set(actor.id, dot)
            node.append(tag)
          }
          dot.x += (actor.x - dot.x) * factor
          dot.y += (actor.y - dot.y) * factor
          const x = (dot.x - left) * scale,
            y = (dot.y - top) * scale
          const tag = dot.node
          const primary = origin.marks && tasks[frame.stage].npc === npc && !!npc
          const hidden = origin.fog && !self && Math.hypot(me.x - dot.x, me.y - dot.y) > 325 && !primary
          tag.hidden = hidden || x < -32 || x > w + 32 || y < -32 || y > h + 32
          if (tag.hidden) continue
          const side = actor.side ?? 'loner'
          const tie = mutual(me.side ?? 'loner', side)
          const action = npc ? report.duties[npc].action : actor.moving ? 'В пути' : 'На месте'
          tag.style.transform =
            'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) translate(-50%,-50%)'
          tag.style.setProperty(
            '--ink',
            tint.current
              ? factions[side].color
              : self
                ? '#fff5d5'
                : tie > 0
                  ? '#99dfa0'
                  : tie < 0
                    ? '#ec7869'
                    : '#f6d46e',
          )
          tag.style.setProperty('--course', actor.angle + 'rad')
          tag.style.setProperty('--clan', factions[side].color)
          tag.dataset.action = action
          tag.title = actor.name + ' · ' + factions[side].title + ' · ' + action
          tag.classList.toggle('target', primary)
          tag.classList.toggle('chosen', actor.id === selected)
          tag.classList.toggle('in-motion', actor.moving)
          tag.classList.toggle('quiet', !origin.labels && !primary && !self)
          tag.classList.toggle('hurt', self && health < 60)
        }
        for (const [key, dot] of dots)
          if (!seen.has(key)) {
            dot.node.remove()
            dots.delete(key)
          }
        ground.clear()
        if (frame.destination) {
          const dest = frame.destination
          const r = 9 + Math.sin(now * 6) * 1.8
          ground.circle(dest.x, dest.y, r).stroke({ color: 0xf9cf74, width: 1.4, alpha: 0.9 })
          ground.circle(dest.x, dest.y, 2).fill({ color: 0xffe6a3, alpha: 0.92 })
        }
        if (!weather) return
        for (let r = 5; r > 0; r--)
          ground
            .circle(fire.x, fire.y - 5, r * (10 + Math.sin(now * 9) * 0.8))
            .fill({ color: 0xff9a22, alpha: 0.045 })
        for (let i = 0; i < 20; i++) {
          const age = (now * 0.73 + i * 0.27) % 1
          ground
            .circle(fire.x + Math.sin(7 * age + i) * age * 13, fire.y - 5 - 49 * age, 0.5 + age * 0.48)
            .fill({ color: 0xffc658, alpha: 1 - age })
        }
        for (let i = 0; i < 54; i++)
          ground
            .circle((i * 397 + now * 7) % width, (i * 163 + now * 10) % height, 0.9)
            .fill({ color: 0xf8e8bd, alpha: 0.21 })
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
      for (const dot of dots.values()) dot.node.remove()
      for (const { tag } of remains) tag.remove()
    }
  }, [camera])
  const player = props.frame.actors.find((a) => a.id === props.id)
  return (
    <>
      <div ref={host} className="field">
        {props.origin.fog && player && <div className="fog" />}
        {failed && <div className="waiting">Карта не загрузилась. Обнови страницу.</div>}
      </div>
      <div className="map-tools" role="group" aria-label="Управление картой">
        <button title="Приблизить" aria-label="Приблизить" onClick={() => camera.magnify(1.25)}>
          <Plus />
        </button>
        <button title="Отдалить" aria-label="Отдалить" onClick={() => camera.magnify(0.8)}>
          <Minus />
        </button>
        <button
          aria-pressed={free}
          aria-label="К персонажу"
          title="Вернуть камеру к персонажу"
          onClick={() => camera.follow()}
        >
          <Crosshair />
        </button>
        <button
          aria-pressed={colors}
          aria-label="Цвета группировок"
          title={colors ? 'Показать отношения' : 'Показать цвета группировок'}
          onClick={() => paint((v) => !v)}
        >
          <Users />
        </button>
      </div>
    </>
  )
}
