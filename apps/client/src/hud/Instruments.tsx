import { useEffect, useState } from 'react'
import { Radiation } from 'lucide-react'
import { catalog, keys, type Item, type Pack } from '@moc/inventory'
import type { Actor, NpcId } from '@moc/shared'
import { width, height, npcIds, npcs } from '@moc/world'
import './instruments.css'

export const digits = (item: Item, count: number) =>
  (item === 'rounds' || item === 'shells' ? '' : 'x') + count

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

export function Gauge({ value, label }: { value: number; label: string }) {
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

export function QuickBelt({ pack, use }: { pack: Pack; use: (item: Item) => void }) {
  return (
    <div className="belt-mini" role="group" aria-label="Быстрые слоты">
      {pack.quick.map((item, i) => {
        const count = pack.stacks[item]?.count ?? 0
        return (
          <button
            key={i}
            title={catalog[item].name + ' · ' + keys[i]}
            aria-label={'Использовать ' + keys[i] + ' · ' + catalog[item].name}
            className={'cell' + (!count ? ' spent' : '')}
            onClick={() => use(item)}
          >
            <ItemArt item={item} />
            {count > 0 && <span className="count">{digits(item, count)}</span>}
            <span className="hotkey">{keys[i]}</span>
          </button>
        )
      })}
    </div>
  )
}

type RadarProps = { player: Actor; radiation?: number; actors?: Actor[]; goal?: NpcId; onOpen?: () => void }
export function Radar({ player, radiation = 0, actors, goal, onOpen }: RadarProps) {
  const span = 316
  const offset = (coordinate: number, size: number) => ((coordinate - span / 2) * 100) / (size - span) + '%'
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 10000)
    return () => clearInterval(interval)
  }, [])
  function marker(target: { x: number; y: number; name: string }, name: string, primary = false) {
    const x = target.x - player.x,
      y = target.y - player.y
    const scale = primary ? Math.max(span, Math.hypot(x, y) * 2.28) : span
    return (
      <i
        key={name}
        title={target.name}
        className={primary ? 'objective' : name.startsWith('actor-') ? 'friend' : ''}
        style={{ left: 50 + (x * 100) / scale + '%', top: 50 + (y * 100) / scale + '%' }}
      />
    )
  }
  return (
    <section className="radar" aria-label="Мини-карта">
      <div
        className="scope"
        style={{
          backgroundSize: '100% 100%, ' + (width * 100) / span + '% auto',
          backgroundPosition: 'center, ' + offset(player.x, width) + ' ' + offset(player.y, height),
        }}
      >
        {npcIds.map((id) => marker(npcs[id], id, id === goal))}
        {actors?.filter((a) => a.id !== player.id).map((a) => marker(a, 'actor-' + a.id))}
      </div>
      <span className="dial" />
      <span className="needle" style={{ transform: 'rotate(' + player.angle + 'rad)' }} />
      <span className="sight">{onOpen ? '' : '◎'}</span>
      <time>{now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</time>
      {actors && (
        <span className="population" title={'В сети · ' + actors.length}>
          {actors.length}
        </span>
      )}
      {radiation > 0 && (
        <span className="hazard" title={'Облучение · ' + radiation + '%'}>
          <Radiation fill="currentColor" />
        </span>
      )}
      {onOpen && (
        <button
          className="radar-button"
          title="Кордон · Карта переправы · M"
          aria-label="Карта местности"
          onClick={onOpen}
        />
      )}
    </section>
  )
}
