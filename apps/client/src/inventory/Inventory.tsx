import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Biohazard, Droplet, Flame, Footprints, Radiation, Radio, Shield, Wind, Zap, X } from 'lucide-react'
import {
  catalog,
  columns,
  equipped,
  ids,
  keys,
  labels,
  limit,
  protection,
  rows,
  weight,
  type Item,
  type Pack,
  type PackCommand,
  type Slot,
} from '@moc/inventory'
import type { Actor } from '@moc/shared'
import { ScrollRail } from '../ScrollRail.tsx'
import { width, height, npcIds, npcs } from '@moc/world'
import { Overlay, Portrait } from '../common.tsx'
import './inventory.css'

type Props = {
  player: Actor
  pack: Pack
  send: (command: PackCommand) => void
  close: () => void
  notice: string
}
type Target = PackCommand['target']
const icons = [Radiation, Radio, Biohazard, Wind, Zap, Shield, Flame, Footprints]
const stats = ['Радиация', 'Пси-воздействие', 'Химия', 'Удар', 'Электричество', 'Броня', 'Жар', 'Защита ног']
const kg = (grams: number) => (grams / 1000).toFixed(1)
const digits = (item: Item, count: number) => (item === 'rounds' || item === 'shells' ? '' : 'x') + count

export function ItemArt({ item }: { item: Item }) {
  const pos = catalog[item].icon
  return (
    <i
      className={'loot loot-' + item}
      aria-hidden
      style={{ backgroundPosition: ((pos % 4) * 100) / 3 + '% ' + (Math.floor(pos / 4) * 100) / 3 + '%' }}
    />
  )
}

function Radar({ player, radiation }: { player: Actor; radiation: number }) {
  const span = 316
  const offset = (coordinate: number, size: number) => ((coordinate - span / 2) * 100) / (size - span) + '%'
  const relative = (delta: number) => 50 + (delta * 100) / span + '%'
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 15000)
    return () => clearInterval(interval)
  }, [])
  return (
    <section className="radar" aria-label="Мини-карта">
      <div
        style={{
          backgroundSize: '100% 100%, ' + (width * 100) / span + '% auto',
          backgroundPosition: 'center, ' + offset(player.x, width) + ' ' + offset(player.y, height),
        }}
      >
        {npcIds.map((id) => (
          <i
            key={id}
            style={{ left: relative(npcs[id].x - player.x), top: relative(npcs[id].y - player.y) }}
            title={npcs[id].name}
          />
        ))}
      </div>
      <span className="dial" />
      <span className="needle" style={{ transform: 'rotate(' + player.angle + 'rad)' }} />
      <span className="sight">◎</span>
      <time>{now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</time>
      {radiation > 0 && (
        <span className="hazard" title={'Облучение · ' + radiation + '%'}>
          <Radiation fill="currentColor" />
        </span>
      )}
    </section>
  )
}

function Gauge({ value, label }: { value: number; label: string }) {
  return (
    <span
      className="gauge"
      title={label + ' · ' + value + '%'}
      role="meter"
      aria-valuenow={value}
      aria-label={label}
      aria-valuemax={100}
      aria-valuemin={0}
    >
      <span style={{ width: value + '%' }} />
    </span>
  )
}

function Measures({ pack }: { pack: Pack }) {
  const values = protection(pack)
  return (
    <>
      <div className="vitals">
        <Gauge value={pack.health} label="Здоровье" />
        <span title={'Сытость · ' + pack.food + '%'}>
          <Droplet fill="currentColor" />
        </span>
        <span title={'Облучение · ' + pack.radiation + '%'}>
          <Radiation fill="currentColor" />
        </span>
      </div>
      <div className="resistance lcd">
        {icons.map((Icon, i) => (
          <div key={i}>
            <Icon />
            <Gauge value={values[i]!} label={stats[i]!} />
          </div>
        ))}
      </div>
    </>
  )
}

function Details({
  item,
  pack,
  act,
  dismiss,
}: {
  item: Item
  pack: Pack
  act: (where: Target) => void
  dismiss: () => void
}) {
  const spec = catalog[item],
    stack = pack.stacks[item]!
  return (
    <aside className="details metal">
      <button className="icon" aria-label="Снять выделение" onClick={dismiss}>
        <X size={17} />
      </button>
      <h3>{spec.name}</h3>
      <small>
        {stack.count} шт. · {kg(stack.count * spec.grams)} кг{' '}
        {spec.condition !== undefined && '· ' + spec.condition + '%'}
      </small>
      <p>{spec.description}</p>
      {spec.slot && (
        <button className="secondary" onClick={() => act('toggle')}>
          {typeof stack.at === 'number' ? 'Экипировать' : 'В рюкзак'}
        </button>
      )}
      {spec.effect && (
        <>
          <button className="secondary" onClick={() => act('use')}>
            Использовать
          </button>
          <div>
            {keys.map((key) => (
              <button key={key} aria-label={'Назначить на ' + key} onClick={() => act(key)}>
                {key}
              </button>
            ))}
          </div>
        </>
      )}
    </aside>
  )
}

export function Inventory({ player, pack, send, close, notice }: Props) {
  const [selected, select] = useState<Item>()
  const [bag, flip] = useState(false)
  const grid = useRef<HTMLDivElement>(null)
  const [ghost, carry] = useState<{ x: number; y: number; item: Item }>()
  const origin = useRef<{ x: number; y: number; item: Item } | undefined>(undefined)
  const block = useRef(false)
  const hovered = useRef<HTMLElement | null>(null)
  const current = selected && pack.stacks[selected] ? selected : undefined

  function act(item: Item, target: Target) {
    send({ type: 'pack', item, target })
    select(undefined)
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.code === 'KeyI') {
        e.preventDefault()
        close()
      }
      const index = keys.findIndex((k) => k === e.code)
      if (index >= 0) {
        e.preventDefault()
        send({ type: 'pack', item: pack.quick[index]!, target: 'use' })
        select(undefined)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [close, pack, send])

  function down(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary) return
    block.current = false
    const handle = (e.target as Element).closest<HTMLElement>('[data-item]')
    if (e.button !== 0 || !handle?.dataset.item) return
    const item = handle.dataset.item as Item
    if (!pack.stacks[item]) return
    origin.current = { x: e.clientX, y: e.clientY, item }
    handle.setPointerCapture(e.pointerId)
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary) return
    const start = origin.current
    if (!start || (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6 && !block.current)) return
    block.current = true
    carry({ x: e.clientX, y: e.clientY, item: start.item })
    hovered.current?.classList.remove('destination')
    hovered.current =
      document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-place]') ?? null
    hovered.current?.classList.add('destination')
  }
  function clear() {
    carry(undefined)
    origin.current = undefined
    hovered.current?.classList.remove('destination')
    hovered.current = null
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary) return
    const dest = hovered.current?.dataset.place
    if (origin.current && dest && block.current) {
      act(origin.current.item, /^\d+$/.test(dest) ? Number(dest) : (dest as Target))
    }
    clear()
  }

  function slotContents(item: Item) {
    const count = pack.stacks[item]!.count
    return (
      <>
        <ItemArt item={item} />
        {count > 1 && <span className="count">{digits(item, count)}</span>}
      </>
    )
  }

  function tile(item: Item | undefined, at: Slot | number, style?: CSSProperties) {
    const label = typeof at === 'number' ? 'Ячейка ' + (at + 1) : labels[at]
    const spec = item && catalog[item]
    return (
      <button
        key={item ?? at}
        data-item={item}
        data-place={at}
        style={style}
        title={spec?.name ?? label}
        aria-label={spec?.name ?? label}
        className={
          'cell ' +
          (typeof at === 'string' ? 'slot-' + at : 'storage-item') +
          (item && current === item ? ' chosen' : '')
        }
        onClick={(e) => {
          if (block.current && e.detail) return
          if (item) select(current === item ? undefined : item)
          else if (current) act(current, at)
        }}
        onDoubleClick={() => {
          if (item && spec && (spec.effect || spec.slot)) act(item, spec.effect ? 'use' : 'toggle')
        }}
        onContextMenu={(event) => {
          event.preventDefault()
          select(item)
        }}
      >
        {item && slotContents(item)}
        {spec?.condition !== undefined && typeof at === 'string' && (
          <Gauge value={spec.condition} label="Состояние" />
        )}
      </button>
    )
  }
  function gear(slot: Slot) {
    return tile(equipped(pack, slot), slot)
  }
  function shortcuts(mini: boolean) {
    return (
      <div className={mini ? 'belt-mini' : 'shortcuts'}>
        {pack.quick.map((item, i) => {
          const count = pack.stacks[item]?.count ?? 0
          return (
            <button
              key={i}
              data-place={keys[i]}
              title={catalog[item].name}
              aria-label={(mini ? 'Использовать ' : 'Быстрый слот ') + keys[i] + ' · ' + catalog[item].name}
              className={'cell' + (!count ? ' spent' : '')}
              onClick={(e) => {
                if (mini || !block.current || !e.detail)
                  current && !mini ? act(current, keys[i]!) : act(item, 'use')
              }}
            >
              <ItemArt item={item} />
              {mini && count > 0 && <span className="count">{digits(item, count)}</span>}
              <span className="hotkey">{keys[i]}</span>
            </button>
          )
        })}
      </div>
    )
  }

  const cells = Array.from({ length: columns * rows }, (_, i) => (
    <div
      className="grid-cell"
      key={i}
      data-place={i}
      onClick={() => {
        if (current && !block.current) act(current, i)
      }}
      style={{ gridColumn: (i % columns) + 1, gridRow: Math.floor(i / columns) + 1 }}
    />
  ))
  return (
    <Overlay className={'inventory ' + (bag ? 'show-bag' : '')} label="Инвентарь" close={close}>
      <Radar player={player} radiation={pack.radiation} />
      {shortcuts(true)}
      <div className="pocket-tabs">
        <button onClick={() => flip(false)} aria-pressed={!bag}>
          Снаряжение
        </button>
        <button onClick={() => flip(true)} aria-pressed={bag}>
          Рюкзак
        </button>
        <button onClick={close} aria-label="Закрыть">
          <X size={22} />
        </button>
      </div>
      <div
        className="rig"
        onPointerDown={down}
        onPointerMove={drag}
        onPointerUp={release}
        onPointerCancel={clear}
      >
        <section className="equipment" aria-label="Снаряжение">
          <div className="worn">
            {gear('sidearm')}
            {gear('mask')}
            {gear('primary')}
            {gear('vest')}
            {gear('scanner')}
          </div>
          {shortcuts(false)}
          <div className="artifacts">
            {gear('belt0')}
            {gear('belt1')}
            {[1, 2, 3].map((i) => (
              <span className="cell locked" key={i} title="Контейнер недоступен">
                <Radiation fill="currentColor" />
              </span>
            ))}
          </div>
          <Measures pack={pack} />
          <button className="exit-pack" onClick={close}>
            Выход
          </button>
        </section>
        <section className="storage" aria-label="Рюкзак">
          <div className="identity">
            <div className="passport">
              <span>{player.name}</span>
              <small>Вольный сталкер</small>
            </div>
            <div className="balance lcd">
              <small>DEPOSIT INFO</small>
              {pack.money} RU
            </div>
            <div className="picture">
              <Portrait index={player.portrait} />
            </div>
          </div>
          <div className="well">
            <div className="grid" ref={grid} tabIndex={0} role="group" aria-label="Ячейки рюкзака">
              {cells}
              {ids.map((id) => {
                const at = pack.stacks[id]?.at
                if (typeof at !== 'number') return null
                const [w, h] = catalog[id].size ?? [1, 1]
                return tile(id, at, {
                  gridColumn: (at % columns) + 1 + ' / span ' + w,
                  gridRow: Math.floor(at / columns) + 1 + ' / span ' + h,
                })
              })}
            </div>
            <ScrollRail viewport={grid} />
          </div>
          <div className="mass lcd">
            <small>WEIGHT INFO</small>
            <span>
              Общий вес: <strong>{kg(weight(pack))} кг</strong> (max {kg(limit)} кг)
            </span>
          </div>
        </section>
      </div>
      {current && (
        <Details
          pack={pack}
          item={current}
          act={(dest) => act(current, dest)}
          dismiss={() => select(undefined)}
        />
      )}
      {ghost && (
        <div className="ghost" style={{ left: ghost.x, top: ghost.y }}>
          <ItemArt item={ghost.item} />
        </div>
      )}
      {notice && (
        <div className="pack-note" role="status">
          {notice}
        </div>
      )}
    </Overlay>
  )
}
