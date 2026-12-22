import { useEffect, useRef, useState } from 'react'
import { BookOpen, ChevronsRight, Heart, Menu, MessageSquare, Backpack } from 'lucide-react'
import type { Origin } from '@moc/characters'
import type { Snapshot } from '@moc/network'
import type { Actor } from '@moc/shared'
import { catalog, equipped, type Item, type Pack } from '@moc/inventory'
import { tasks } from '@moc/dialogues'
import { Gauge, ItemArt, QuickBelt, Radar } from './Instruments.tsx'
import './hud.css'

type HudProps = {
  minute: number
  origin: Origin
  self: Actor
  frame: Snapshot
  pack: Pack
  unread: boolean
  show: (panel: 'diary' | 'map' | 'chat' | 'pause') => void
  openPack: () => void
  use: (item: Item) => void
}

function Reticle({ frame }: Pick<HudProps, 'frame'>) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const cross = ref.current!
    const canvas = cross.closest('main')!
    function aim(event: PointerEvent) {
      if (event.pointerType === 'touch') return
      const hovering = (event.target as Element).matches('.field canvas')
      cross.hidden = !hovering
      if (hovering) {
        cross.style.left = event.clientX + 'px'
        cross.style.top = event.clientY + 'px'
      }
    }
    function reset() {
      cross.style.removeProperty('left')
      cross.style.removeProperty('top')
      cross.hidden = false
    }
    canvas.addEventListener('pointermove', aim)
    canvas.addEventListener('pointerleave', reset)
    return () => {
      canvas.removeEventListener('pointermove', aim)
      canvas.removeEventListener('pointerleave', reset)
    }
  }, [])
  return <div ref={ref} aria-hidden className={'reticle' + (frame.destination ? ' tracking' : '')} />
}

const displays = {
  rifle: { capacity: 30, ammo: 'rounds' },
  pistol: { capacity: 12, ammo: 'shells' },
} as const

function Status({ pack, openPack, show, unread }: Pick<HudProps, 'pack' | 'openPack' | 'show' | 'unread'>) {
  const [secondary, flip] = useState(false)
  const primary = equipped(pack, 'primary')
  const sidearm = equipped(pack, 'sidearm')
  const current = secondary ? (sidearm ?? primary) : (primary ?? sidearm)
  const arm = current === 'pistol' || current === 'rifle' ? current : undefined
  const ammo = arm && displays[arm].ammo
  const shots = ammo ? (pack.stacks[ammo]?.count ?? 0) : 0
  const capacity = arm ? displays[arm].capacity : 0
  const grenades = pack.stacks.grenade?.count ?? 0
  const summary = arm
    ? catalog[arm].name + ' · Ёмкость магазина ' + capacity + ' · Патроны ' + shots + ' · Гранаты ' + grenades
    : 'Оружие не экипировано'
  return (
    <section className="instruments" aria-label="Состояние персонажа">
      <div className="instrument-case">
        <div className="instrument-bars">
          <Heart fill="currentColor" />
          <Gauge value={pack.health} label="Здоровье" />
          <ChevronsRight strokeWidth={4} />
          <Gauge value={pack.food} label="Сытость" />
        </div>
        <div className="switches">
          <button title="Дневник КПК · J" aria-label="Дневник" onClick={() => show('diary')}>
            <BookOpen />
          </button>
          <button
            className={unread ? 'unread' : ''}
            title="Чат · Enter"
            aria-label="Чат"
            onClick={() => show('chat')}
          >
            <MessageSquare />
          </button>
        </div>
        <button
          className="counter"
          aria-label="Боезапас"
          title={summary + (primary && sidearm ? ' · Нажми для переключения' : '')}
          onClick={() => (primary && sidearm ? flip(!secondary) : openPack())}
        >
          <span className="magazine">{capacity || '–'}</span>
          <span className="reserve">{shots}</span>
          <span className="grenades">{grenades}</span>
        </button>
      </div>
      <button className="ammo-case" title="Инвентарь · I" aria-label="Инвентарь" onClick={openPack}>
        {ammo ? <ItemArt item={ammo} /> : <Backpack />}
      </button>
    </section>
  )
}

export function Hud(props: HudProps) {
  const { frame, self, pack, show, use } = props
  const task = tasks[frame.stage]
  return (
    <div className="field-hud">
      <Reticle frame={frame} />
      <Radar
        minute={props.minute}
        positions={frame.positions}
        player={self}
        actors={frame.actors}
        goal={props.origin.marks ? task.npc : undefined}
        span={props.origin.profession === 'cartographer' ? 450 : 316}
        onOpen={() => show('map')}
      />
      <button className="field-menu" aria-label="Меню игры" title="Меню · Esc" onClick={() => show('pause')}>
        <Menu />
      </button>
      <QuickBelt pack={pack} use={use} />
      <Status {...props} />
    </div>
  )
}
