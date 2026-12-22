import { catalog, limit, columns, ids, keys, rows, type Item, type Location, type Slot } from './catalog.ts'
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

export const fallenIds = ['som', 'postman', 'topol'] as const
export type FallenId = (typeof fallenIds)[number]
export const fallen = {
  som: {
    name: 'Миша Сом',
    x: 624,
    y: 629,
    portrait: 0,
    role: 'Проводник',
    note: 'В кармане намокший билет на речной трамвай. На обороте выведено «На четвёртый звон не иди».',
  },
  postman: {
    name: 'Вадим Почтарь',
    x: 1180,
    y: 569,
    portrait: 1,
    role: 'Курьер',
    note: 'Сверху в рюкзаке сухой конверт. Штемпель на нём поставлен на семь минут позже последней отметки КПК.',
  },
  topol: {
    name: 'Сержант Тополь',
    x: 728,
    y: 342,
    portrait: 2,
    role: 'Военный',
    note: 'Под крышкой компаса — фотография моста. Если присмотреться, на ней три одинаковые переправы.',
  },
}
export const searchRange = 64
export const isFallen = (id: string): id is FallenId => fallenIds.some((key) => key === id)
export type Stock = { funds: number | null; goods: Partial<Record<Item, number>> }
export function localStocks() {
  return {
    guide: { funds: 1700, goods: { can: 4, bread: 5, bandage: 6, kit: 2 } },
    operator: { funds: 1250, goods: { antidote: 4, kit: 4, can: 2 } },
    courier: { funds: 2100, goods: { bread: 7, sausage: 5, can: 3, bandage: 4 } },
    watch: { funds: 1300, goods: { kit: 4, antidote: 1, bandage: 3 } },
    som: { funds: null, goods: { rounds: 25, shells: 26, kit: 1, bandage: 2, antidote: 1, can: 1 } },
    postman: { funds: null, goods: { can: 2, bread: 2, bandage: 3, sausage: 1 } },
    topol: { funds: null, goods: { rounds: 35, kit: 2, bandage: 1, shells: 12 } },
  } satisfies Record<string, Stock>
}
export type Source = keyof ReturnType<typeof localStocks>
export type Listing = { source: Source; stock: Stock }
export const prices: Partial<Record<Item, number>> = {
  kit: 230,
  bandage: 70,
  bread: 50,
  sausage: 100,
  antidote: 275,
  can: 135,
}
export type Transfer = {
  type: 'transfer'
  source: Source
  action: 'take' | 'buy' | 'sell'
  item: Item | 'all'
}
export function askPrice(item: Item, action: 'buy' | 'sell') {
  const price = prices[item]
  return price ? Math.floor(price * (action === 'buy' ? 1 : 0.55)) : 0
}

// No client-provided amounts or balances. Complete each transfer before accepting another player's request.
export function transfer(pack: Pack, stock: Stock, { item, action }: Transfer) {
  const shop = stock.funds !== null
  if (shop === (action === 'take') || (item === 'all' && shop)) return 'Недоступное действие'
  const goods = stock.goods
  if (action === 'sell' && item !== 'all' && stock.funds !== null) {
    const stack = pack.stacks[item]
    const cost = askPrice(item, action)
    if (!stack || !cost || typeof stack.at !== 'number') return 'Этот предмет нельзя продать'
    if (cost > stock.funds) return 'У собеседника не хватает денег'
    stock.funds -= cost
    pack.money += cost
    goods[item] = (goods[item] ?? 0) + 1
    if (--stack.count === 0) delete pack.stacks[item]
    return
  }
  const picked = item === 'all' ? ids.filter((id) => goods[id]) : [item]
  if (!picked.length) return 'Здесь уже пусто'
  const copy = structuredClone(pack)
  let total = 0
  for (const id of picked) {
    const count = goods[id]
    if (!count) return 'Предмет уже забрали'
    const qty = shop ? 1 : count
    const price = askPrice(id, 'buy')
    if (shop && !price) return 'Нет в продаже'
    const slot = copy.stacks[id]
    if (slot) slot.count += qty
    else {
      const at = empty(copy, id)
      if (at === undefined) return 'В рюкзаке нет места'
      copy.stacks[id] = { at, count: qty }
    }
    if (shop) total += price
  }
  if (weight(copy) > limit) return 'Перевес. Освободи рюкзак'
  if (pack.money < total) return 'Не хватает денег'
  pack.stacks = copy.stacks
  pack.money -= total
  if (stock.funds !== null) stock.funds += total
  for (const id of picked) {
    if (shop && goods[id]! > 1) goods[id] = goods[id]! - 1
    else delete goods[id]
  }
}
