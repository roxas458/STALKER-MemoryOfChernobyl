import { useRef, useState } from 'react'
import {
  askPrice,
  catalog,
  columns,
  fallen,
  ids,
  isFallen,
  rows,
  type Item,
  type Listing,
  type Transfer,
} from '@moc/inventory'
import { npcs } from '@moc/world'
import { ItemArt, digits } from '../hud/Instruments.tsx'
import { ScrollRail } from '../ScrollRail.tsx'
import { Portrait } from '../common.tsx'
import './exchange.css'

export function Exchange({ listing, send }: { listing: Listing; send: (v: Transfer) => void }) {
  const {
    stock: { funds, goods },
    source,
  } = listing
  const trade = !isFallen(source)
  const profile = isFallen(source) ? fallen[source] : npcs[source]
  const [highlight, show] = useState<Item>()
  const active = highlight && goods[highlight] ? highlight : undefined
  const grid = useRef<HTMLDivElement>(null)
  const available = ids.filter((id) => goods[id])
  const total = available.reduce((sum, id) => sum + catalog[id].grams * goods[id]!, 0)
  let cursor = 0
  function take(item: Item | 'all') {
    send({ type: 'transfer', source, item, action: trade ? 'buy' : 'take' })
  }
  return (
    <section
      className={'outside storage ' + (trade ? 'shop' : 'remains')}
      aria-label={trade ? 'Товары' : 'Вещи погибшего'}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="identity">
        <div className="passport">
          <span>{profile.name}</span>
          <small>{profile.role}</small>
        </div>
        <div className="balance lcd">
          <small>{trade ? 'DEPOSIT INFO' : 'СИГНАЛ КПК ПОТЕРЯН'}</small>
          {trade ? funds + ' RU' : '—'}
        </div>
        <div className="picture">
          <Portrait index={profile.portrait} />
        </div>
      </div>
      <div className="well">
        <div className="grid" ref={grid} tabIndex={0} role="group" aria-label="Содержимое">
          {Array.from({ length: columns * rows }, (_, i) => (
            <div
              className="grid-cell"
              key={i}
              style={{ gridColumn: (i % columns) + 1, gridRow: Math.floor(i / columns) + 1 }}
            />
          ))}
          {available.map((id) => {
            const spec = catalog[id],
              w = spec.size?.[0] ?? 1
            if ((cursor % columns) + w > columns) cursor += columns - (cursor % columns)
            const at = cursor
            cursor += w
            const price = askPrice(id, 'buy')
            const label = trade ? 'Выбрать · ' + spec.name : 'Взять · ' + spec.name
            return (
              <button
                className={'cell storage-item' + (active === id ? ' chosen' : '')}
                key={id}
                title={trade ? spec.name + ' · ' + price + ' RU' : label}
                aria-label={label}
                data-stock={id}
                style={{
                  gridColumn: (at % columns) + 1 + ' / span ' + w,
                  gridRow: Math.floor(at / columns) + 1,
                }}
                onPointerEnter={() => {
                  if (!trade) show(id)
                }}
                onClick={() => (trade ? show(id) : take(id))}
              >
                <ItemArt item={id} />
                {goods[id]! > 1 && <span className="count">{digits(id, goods[id]!)}</span>}
              </button>
            )
          })}
        </div>
        <ScrollRail viewport={grid} />
        <div className="finding">
          {!available.length
            ? 'Рюкзак пуст'
            : trade
              ? active
                ? catalog[active].description
                : 'Выбери товар слева или вещь для продажи в своём рюкзаке.'
              : isFallen(source)
                ? fallen[source].note
                : null}
        </div>
        <button
          className="exit-pack"
          disabled={!available.length || (trade && !active)}
          onClick={() => (trade ? active && take(active) : take('all'))}
        >
          {trade ? (active ? 'Купить · ' + askPrice(active, 'buy') + ' RU' : 'Выбери товар') : 'Взять всё'}
        </button>
      </div>
      <div className="mass lcd">
        <small>WEIGHT INFO</small>
        <span>
          {active ? catalog[active].name + ' · ' : ''}Общий вес:{' '}
          <strong>{(total / 1000).toFixed(1)} кг</strong>
        </span>
      </div>
    </section>
  )
}
