import { useState, type FormEvent } from 'react'
import { portraits } from '@moc/shared'
import type { Authorization } from '@moc/network'
import { catalog, ids, weight, type Item } from '@moc/inventory'
import {
  allowance,
  attitude,
  bases,
  careers,
  expense,
  factions,
  loadout,
  neighbours,
  origins,
  professions,
  provisions,
  regular,
  settlements,
  supplies,
  type Origin,
  type Supply,
} from '@moc/characters'
import { Overlay, Portrait } from './common.tsx'
import { Insignia } from './Insignia.tsx'
import { ItemArt } from './hud/Instruments.tsx'
import './creator.css'

const given = [
  'Илья',
  'Семён',
  'Павел',
  'Степан',
  'Анна',
  'Вера',
  'Елена',
  'Виктор',
  'Кира',
  'Захар',
  'Лука',
  'Антон',
]
const nicknames = [
  'Север',
  'Сыч',
  'Шторм',
  'Сорока',
  'Клевер',
  'Вьюга',
  'Гриф',
  'Косой',
  'Полюс',
  'Кедр',
  'Туман',
  'Ртуть',
  'Юг',
  'Декабрь',
  'Сосна',
  'Полночь',
]
const pick = <T,>(set: readonly T[]) => set[Math.floor(Math.random() * set.length)]!
const initials = () => pick(nicknames) + String(10 + Math.floor(Math.random() * 90))
const modes = [
  ['marks', 'Сюжетные метки'],
  ['labels', 'Имена на карте'],
  ['colors', 'Цвета группировок'],
  ['fog', 'Туман на карте'],
] as const

export function Creator({
  submit,
  close,
  busy,
  message,
}: {
  submit: (data: Authorization) => void
  close: () => void
  busy: boolean
  message: string
}) {
  const [chosen, set] = useState(regular)
  const [portrait, choose] = useState<(typeof portraits)[number]>(0)
  const [name, call] = useState('')
  const [detail, details] = useState(false)
  const [item, show] = useState<Item>()
  const update = (fields: Partial<Origin>) => set((prev) => ({ ...prev, ...fields }))
  const group = factions[chosen.faction]
  const pack = loadout(chosen)
  const cost = expense(chosen.extras)
  function cycle(side: boolean) {
    if (side) update({ faction: origins[(origins.indexOf(chosen.faction) + 1) % origins.length]! })
    else choose(portraits[(portraits.indexOf(portrait) + 1) % portraits.length]!)
  }
  function randomize() {
    choose(pick(portraits))
    call(initials())
    const options = [...supplies]
    const extras: Supply[] = []
    while (options.length) {
      const id = options.splice(Math.floor(Math.random() * options.length), 1)[0]!
      if (expense(extras) + provisions[id].price <= allowance) extras.push(id)
    }
    update({
      firstName: pick(given),
      profession: pick(professions),
      start: pick(bases),
      faction: pick(origins),
      extras,
    })
  }
  function toggle(id: Supply) {
    const extras = chosen.extras.includes(id) ? chosen.extras.filter((x) => x !== id) : [...chosen.extras, id]
    if (expense(extras) <= allowance) update({ extras })
  }
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const password = String(new FormData(event.currentTarget).get('password'))
    submit({ mode: 'register', portrait, name: name.trim(), password, origin: chosen })
  }
  return (
    <Overlay className="creator" label="Новая игра" close={close}>
      <form onSubmit={send} className="creation">
        <section className="rust origin">
          <h2>Персонаж</h2>
          <div className="history">
            <div className="relations">
              Отношения
              <br />
              группировок
              <ul>
                {neighbours.map((n, i) =>
                  n === group.title ? null : (
                    <li key={n} className={'bond' + attitude(chosen.faction, i)}>
                      {n}
                    </li>
                  ),
                )}
              </ul>
            </div>
            <div className="origin-copy">
              <div className="chapter">
                <b>{group.title}</b>
                <button type="button" onClick={() => details(!detail)}>
                  {detail ? 'Описание' : 'Биография'}
                </button>
              </div>
              {!detail ? (
                <>
                  <p>{group.description}</p>
                  <p>{group.history}</p>
                  <small>{group.bonus}</small>
                </>
              ) : (
                <>
                  <label>
                    Имя
                    <input
                      value={chosen.firstName}
                      onChange={(e) => update({ firstName: e.target.value.replace(/[^\p{L} -]/gu, '') })}
                      maxLength={28}
                      placeholder="Вымышленное имя"
                    />
                  </label>
                  <label>
                    Биография
                    <textarea
                      placeholder="Что привело тебя на Кордон?"
                      maxLength={180}
                      value={chosen.bio}
                      onChange={(e) => update({ bio: e.target.value.replace(/[\p{Cc}\p{Cf}]/gu, ' ') })}
                    />
                  </label>
                </>
              )}
            </div>
          </div>
          <div className="documents">
            <button
              type="button"
              className="origin-art"
              aria-label="Сменить группировку"
              title="Следующая группировка"
              onClick={() => cycle(true)}
            >
              <Insignia side={chosen.faction} />
              <span>Группировка</span>
            </button>
            <button
              type="button"
              className="origin-art"
              aria-label="Сменить портрет"
              title="Следующий портрет"
              onClick={() => cycle(false)}
            >
              <Portrait index={portrait} />
              <span>Профиль</span>
            </button>
            <div className="sign-in">
              <label>
                Позывной
                <input
                  aria-label="Позывной"
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={18}
                  pattern="[а-яА-ЯёЁa-zA-Z0-9_\-]{3,18}"
                  placeholder="Сталкер"
                  value={name}
                  onChange={(e) => call(e.target.value)}
                />
              </label>
              <label>
                Пароль
                <input
                  aria-label="Пароль"
                  name="password"
                  autoComplete="new-password"
                  type="password"
                  required
                  minLength={8}
                  maxLength={96}
                  placeholder="От 8 символов"
                />
              </label>
              <select
                aria-label="Начальная локация"
                value={chosen.start}
                onChange={(e) => update({ start: e.target.value as Origin['start'] })}
              >
                {bases.map((base) => (
                  <option key={base} value={base}>
                    {settlements[base]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>
        <section className="rust kit-start">
          <h2>Снаряжение</h2>
          <div className="bag-items">
            {ids
              .filter((id) => pack.stacks[id])
              .map((id) => (
                <button
                  key={id}
                  type="button"
                  title={catalog[id].name}
                  onPointerEnter={() => show(id)}
                  onFocus={() => show(id)}
                  onClick={() => show(id)}
                  aria-label={catalog[id].name}
                >
                  <ItemArt item={id} />
                  {pack.stacks[id]!.count > 1 && <small>×{pack.stacks[id]!.count}</small>}
                </button>
              ))}
          </div>
          <div className="inspect-start" aria-live="polite">
            {item ? (
              <>
                {catalog[item].name} · {catalog[item].grams} г
              </>
            ) : (
              <>Вес · {(weight(pack) / 1000).toFixed(1)} кг</>
            )}
          </div>
          <div className="start-ledger">
            Осталось <b>{allowance - cost}</b> очков
          </div>
        </section>
        <section className="rust add-start">
          <h2>Дополнительно</h2>
          <div className="supply-list">
            {supplies.map((id) => {
              const spec = provisions[id]
              const selected = chosen.extras.includes(id)
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={'Добавить · ' + catalog[id].name}
                  aria-pressed={selected}
                  disabled={!selected && spec.price + cost > allowance}
                  onClick={() => toggle(id)}
                  title={catalog[id].description}
                >
                  <ItemArt item={id} />
                  <span>
                    {catalog[id].name} ×{spec.count}
                  </span>
                  <b>
                    {selected ? '−' : '+'}
                    {spec.price}
                  </b>
                </button>
              )
            })}
          </div>
          <div className="start-ledger">
            Потрачено <b>{cost}</b> / {allowance}
          </div>
        </section>
        <section className="rust rules">
          <h2>Режимы</h2>
          <div className="parameters">
            <label>
              Сложность игры
              <select
                title="Начальное здоровье, сытость и облучение"
                value={chosen.difficulty}
                onChange={(e) => update({ difficulty: e.target.value as Origin['difficulty'] })}
              >
                <option value="easy">Лёгкая</option>
                <option value="normal">Средняя</option>
                <option value="hard">Тяжёлая</option>
              </select>
            </label>
            <label>
              Экономика
              <select
                title="Начальная сумма в RU"
                value={chosen.economy}
                onChange={(e) => update({ economy: e.target.value as Origin['economy'] })}
              >
                <option value="easy">Турист</option>
                <option value="normal">Сталкер</option>
                <option value="hard">Мастер</option>
              </select>
            </label>
          </div>
          <div className="modes">
            <div className="mode-flags">
              {modes.map(([key, label]) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={chosen[key]}
                    onChange={() => update({ [key]: !chosen[key] })}
                  />
                  {label}
                </label>
              ))}
            </div>
            <div className="profession">
              <label>
                Специализация
                <select
                  value={chosen.profession}
                  onChange={(e) => update({ profession: e.target.value as Origin['profession'] })}
                >
                  {professions.map((id) => (
                    <option key={id} value={id}>
                      {careers[id][0]}
                    </option>
                  ))}
                </select>
              </label>
              <p>{careers[chosen.profession][1]}</p>
            </div>
            <div className="origin-stats">
              <b>Сентябрь 2011 · Кордон</b>
              <span>
                Здоровье {pack.health}% · Сытость {pack.food}%
              </span>
              <span>
                Облучение {pack.radiation}% · {pack.money} RU
              </span>
            </div>
          </div>
          {message && (
            <div className="create-alert" role="alert">
              {message}
            </div>
          )}
          <footer>
            <button type="button" onClick={close}>
              Назад
            </button>
            <button type="button" onClick={randomize}>
              Случайно
            </button>
            <button type="submit" disabled={busy}>
              {busy ? 'Вход…' : 'Начать'}
            </button>
          </footer>
        </section>
      </form>
    </Overlay>
  )
}
