import { starter, type Item } from '@moc/inventory'
import type { Faction, NpcId, Point } from '@moc/shared'
import { spawns } from '@moc/world'

export const origins = ['loner', 'science', 'freedom'] as const
export const professions = ['traveller', 'medic', 'guide', 'cartographer', 'trader', 'researcher'] as const
export const bases = ['camp', 'depot', 'relay'] as const
export const levels = ['easy', 'normal', 'hard'] as const
export const supplies = ['kit', 'bandage', 'antidote', 'can', 'bread', 'sausage', 'rounds', 'shells'] as const
export type Supply = (typeof supplies)[number]
export const allowance = 1000
export const provisions: Record<Supply, { count: number; price: number }> = {
  kit: { count: 2, price: 350 },
  bandage: { count: 3, price: 120 },
  antidote: { count: 1, price: 300 },
  can: { count: 2, price: 180 },
  bread: { count: 2, price: 60 },
  sausage: { count: 1, price: 90 },
  rounds: { count: 30, price: 240 },
  shells: { count: 24, price: 160 },
}
export const careers = {
  traveller: ['Странник', 'Привык ночевать в дороге. Обычный походный запас.'],
  medic: ['Медик', 'Вёз санитарную сумку на болота. Ещё две аптечки.'],
  guide: ['Проводник', 'Знает тропы у моста. Двигается на 12% быстрее.'],
  cartographer: ['Картограф', 'Снимает карту реки. Видит на радаре больше местности.'],
  trader: ['Торговец', 'Получил аванс за первую поставку. Ещё 500 RU.'],
  researcher: ['Исследователь', 'Изучает следы выброса. Получает две дозы антирада.'],
} as const
export const settlements = { camp: 'Кордон · Костёр', depot: 'Кордон · У склада', relay: 'Кордон · Вышка' }
export type Origin = {
  firstName: string
  bio: string
  faction: (typeof origins)[number]
  profession: (typeof professions)[number]
  start: (typeof bases)[number]
  difficulty: (typeof levels)[number]
  economy: (typeof levels)[number]
  extras: Supply[]
  marks: boolean
  colors: boolean
  labels: boolean
  fog: boolean
}
export function regular(): Origin {
  return {
    firstName: '',
    bio: '',
    faction: 'loner',
    profession: 'traveller',
    start: 'camp',
    difficulty: 'normal',
    economy: 'normal',
    extras: [],
    marks: true,
    colors: false,
    labels: true,
    fog: false,
  }
}

export const factions = {
  loner: {
    title: 'Одиночки',
    color: '#e4b458',
    description:
      'Ходят за периметр по одному, а у огня делятся новостями. Никто не отдаёт приказов. За дорогу и людей, которых берёшь с собой, отвечаешь сам.',
    history:
      'После первого выброса на Кордоне остались проводники. Их костры до сих пор отмечают безопасные тропы.',
    bonus: 'Свободный маршрут. Стандартное снаряжение.',
  },
  science: {
    title: 'Учёные',
    color: '#ef9565',
    description:
      'Полевой отряд сверяет показания приборов по обе стороны реки. Вчера у двух часов, снятых с одной мачты, разница составила целых семь минут.',
    history: 'Лаборатория наняла местных следопытов после потери связи с экспедицией у болот.',
    bonus: 'Полевой контракт. Один антирад и 250 RU.',
  },
  freedom: {
    title: 'Свобода',
    color: '#99c26d',
    description:
      'Считают, что карта безопасных дорог должна быть открыта всем. Ставят ретрансляторы на границе военных постов и выводят людей из тумана.',
    history: 'Передовой отряд пришёл на Кордон вслед за караваном, пропавшим у старой переправы.',
    bonus: 'Припасы отряда. Три бинта и две банки консервов.',
  },
  sky: {
    title: 'Чистое небо',
    color: '#80ccea',
    description: 'Ищут причину всё более частых выбросов и проверяют записи со старых радиостанций.',
    history: 'На болотах действует закрытая исследовательская группа.',
    bonus: 'Приглашение можно получить во время задания «Семь минут».',
  },
}
export const affiliation: Record<NpcId, Faction> = {
  guide: 'loner',
  courier: 'freedom',
  watch: 'loner',
  operator: 'sky',
}
export const residents = {
  guide: {
    rank: 'Ветеран',
    note: 'Зажигает огонь всякий раз, когда кто-то переходит реку. Считает пришедших по оставленным у костра кружкам.',
  },
  operator: {
    rank: 'Опытная',
    note: 'Бывшая радистка речного порта. Пишет эфир на обе стороны кассеты. На одной стороне всегда указывает время по часам на вышке.',
  },
  courier: {
    rank: 'Опытный',
    note: 'До выброса развозил почту. По звуку шагов на настиле различает, кто идёт с пустым рюкзаком.',
  },
  watch: {
    rank: 'Ветеран',
    note: 'Служил смотрителем моста. Сохранил табель обходов и ключ от будки, которой больше нет.',
  },
}
export const neighbours = [
  'Долг',
  'Чистое небо',
  'Монолит',
  'Учёные',
  'Бандиты',
  'Наёмники',
  'Военные',
  'Свобода',
  'Одиночки',
]
const ties = {
  loner: [0, 0, -1, 1, -1, -1, -1, 0, 1],
  science: [1, 1, -1, 1, -1, 0, 1, 0, 1],
  freedom: [-1, 0, -1, 0, -1, 0, -1, 1, 0],
  sky: [0, 1, -1, 1, -1, -1, 0, 0, 0],
}
export function attitude(side: Faction, index: number) {
  return ties[side][index] ?? 0
}
export function mutual(side: Faction, other: Faction) {
  return attitude(side, neighbours.indexOf(factions[other].title))
}
export function expense(items: Supply[]) {
  return items.reduce((v, id) => v + provisions[id].price, 0)
}
export function startPoint(origin: Origin, count: number): Point {
  if (origin.start === 'camp') return spawns[count % spawns.length]!
  const dx = (count % 3) * 23
  return origin.start === 'depot' ? { x: 405 + dx, y: 342 } : { x: 1260 + dx, y: 419 }
}
export function loadout(origin: Origin) {
  if (new Set(origin.extras).size !== origin.extras.length || expense(origin.extras) > allowance)
    throw new Error('Недопустимый набор')
  const pack = starter()
  function give(item: Item, count: number) {
    const stack = pack.stacks[item]
    if (stack) stack.count += count
    else pack.stacks[item] = { at: 9, count }
  }
  pack.money = { easy: 3500, normal: 2500, hard: 1000 }[origin.economy]
  if (origin.difficulty === 'easy') Object.assign(pack, { health: 100, food: 90, radiation: 0 })
  if (origin.difficulty === 'hard') Object.assign(pack, { health: 55, food: 32, radiation: 18 })
  if (origin.faction === 'science') {
    give('antidote', 1)
    pack.money += 250
  }
  if (origin.faction === 'freedom') {
    give('bandage', 3)
    give('can', 2)
  }
  if (origin.profession === 'medic') give('kit', 2)
  if (origin.profession === 'researcher') give('antidote', 2)
  if (origin.profession === 'trader') pack.money += 500
  for (const item of origin.extras) give(item, provisions[item].count)
  return pack
}
