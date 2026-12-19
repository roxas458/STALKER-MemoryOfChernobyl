import { catalog, columns, ids, keys, rows, type Item, type Location, type Slot } from './catalog.ts'
export * from './catalog.ts'

export type Stack = { at: Location; count: number }
export type Pack = {
  version: 1
  money: number
  health: number
  food: number
  radiation: number
  stacks: Partial<Record<Item, Stack>>
  quick: Item[]
}
export type PackCommand = {
  type: 'pack'
  item: Item
  target: Location | (typeof keys)[number] | 'toggle' | 'use'
}

export function starter(): Pack {
  const stack = (at: Location, count = 1) => ({ at, count })
  return {
    version: 1,
    money: 2500,
    health: 80,
    food: 64,
    radiation: 4,
    quick: ['kit', 'bandage', 'antidote', 'can'],
    stacks: {
      mask: stack('mask'),
      vest: stack('vest'),
      scanner: stack('scanner'),
      rifle: stack('primary'),
      pistol: stack('sidearm'),
      grenade: stack(0, 2),
      rounds: stack(1, 180),
      shells: stack(3, 150),
      sausage: stack(4),
      can: stack(5, 2),
      bread: stack(6),
      kit: stack(7, 4),
      bandage: stack(8, 2),
    },
  }
}

export function weight(pack: Pack) {
  return ids.reduce((total, id) => total + (pack.stacks[id]?.count ?? 0) * catalog[id].grams, 0)
}

export function equipped(pack: Pack, slot: Slot) {
  return ids.find((id) => pack.stacks[id]?.at === slot)
}

export function protection(pack: Pack) {
  const armor = equipped(pack, 'vest') ? 1 : 0
  const filter = equipped(pack, 'mask') ? 1 : 0
  const heat = typeof pack.stacks.spark?.at === 'string' ? 30 : 0
  return [
    filter * 8,
    armor * 12,
    filter * 21,
    armor * 14,
    armor * 4,
    armor * 17,
    armor * 4 + heat,
    armor * 23,
  ]
}

// Derive occupied cells from the authoritative stacks. No independent client item counts.
function fits(pack: Pack, id: Item, at: Location) {
  const item = catalog[id]
  if (typeof at === 'string') {
    if (item.slot !== at && !(item.slot === 'belt0' && at === 'belt1')) return false
    return !at.startsWith('belt') || !!equipped(pack, 'vest')
  }
  const [w, h] = item.size ?? [1, 1]
  const x = at % columns,
    y = Math.floor(at / columns)
  if (!Number.isInteger(at) || at < 0 || x + w > columns || y + h > rows) return false
  return ids.every((other) => {
    const pos = pack.stacks[other]?.at
    if (other === id || typeof pos !== 'number') return true
    const [ow, oh] = catalog[other].size ?? [1, 1]
    const ox = pos % columns,
      oy = Math.floor(pos / columns)
    return ox >= x + w || oy >= y + h || ox + ow <= x || oy + oh <= y
  })
}

function empty(pack: Pack, id: Item) {
  for (let at = 0; at < rows * columns; at++) if (fits(pack, id, at)) return at
}

export function reward(pack: Pack) {
  for (const id of ['spark', 'antidote'] as const) {
    const at = empty(pack, id)
    if (at !== undefined && !pack.stacks[id]) pack.stacks[id] = { at, count: 1 }
  }
  pack.money += 350
}

function use(pack: Pack, id: Item, stack: Stack) {
  const effect = catalog[id].effect
  if (!effect) return 'Предмет нельзя использовать'
  const health = Math.min(100, pack.health + (effect.health ?? 0))
  const food = Math.min(100, pack.food + (effect.food ?? 0))
  const radiation = Math.max(0, pack.radiation + (effect.radiation ?? 0))
  if (health === pack.health && food === pack.food && radiation === pack.radiation)
    return 'Сейчас в этом нет нужды'
  Object.assign(pack, { health, food, radiation })
  if (--stack.count === 0) delete pack.stacks[id]
}

export function arrange(pack: Pack, { item, target }: PackCommand): string | undefined {
  const stack = pack.stacks[item]
  if (!stack) return 'Нет в рюкзаке'
  const spec = catalog[item]
  if (target === 'use') return use(pack, item, stack)
  if (target === 'F1' || target === 'F2' || target === 'F3' || target === 'F4') {
    if (!spec.effect) return 'Здесь можно закрепить только расходник'
    const old = pack.quick.indexOf(item)
    const next = keys.indexOf(target)
    if (old !== -1) pack.quick[old] = pack.quick[next]!
    pack.quick[next] = item
    return
  }
  const at = target === 'toggle' ? (typeof stack.at === 'number' ? spec.slot : empty(pack, item)) : target
  if (at === undefined) return 'Нет подходящей ячейки'
  if (at === stack.at) return
  if (item === 'vest' && (equipped(pack, 'belt0') || equipped(pack, 'belt1')))
    return 'Сначала сними артефакты'
  if (!fits(pack, item, at)) return 'Предмет не помещается в эту ячейку'
  stack.at = at
}
