export const slots = ['sidearm', 'mask', 'vest', 'scanner', 'primary', 'belt0', 'belt1'] as const
export const keys = ['F1', 'F2', 'F3', 'F4'] as const
export type Slot = (typeof slots)[number]
export type Location = Slot | number
export const columns = 7
export const rows = 18
export const limit = 50000
export const labels: Record<Slot, string> = {
  sidearm: 'Дополнительное оружие',
  mask: 'Маска',
  vest: 'Костюм',
  scanner: 'Детектор',
  primary: 'Основное оружие',
  belt0: 'Контейнер 1',
  belt1: 'Контейнер 2',
}

type Spec = {
  name: string
  icon: number
  grams: number
  description: string
  slot?: Slot
  size?: [number, number]
  condition?: number
  effect?: { health?: number; food?: number; radiation?: number }
}

const items = {
  mask: {
    name: 'Противогаз',
    icon: 0,
    grams: 900,
    slot: 'mask',
    size: [2, 2],
    condition: 74,
    description: 'Защита от едкого тумана и пыли.',
  },
  vest: {
    name: 'Жилет «Рубеж»',
    icon: 1,
    grams: 6200,
    slot: 'vest',
    size: [2, 3],
    condition: 70,
    description: 'Полевой жилет с двумя контейнерами для артефактов.',
  },
  scanner: {
    name: 'Детектор «Струна»',
    icon: 2,
    grams: 450,
    slot: 'scanner',
    description: 'Приёмник аномальных сигналов.',
  },
  grenade: {
    name: 'Граната',
    icon: 3,
    grams: 350,
    description: 'Боевой предмет. Применение в этой версии недоступно.',
  },
  kit: {
    name: 'Аптечка',
    icon: 4,
    grams: 200,
    effect: { health: 35 },
    description: 'Восстанавливает 35 ед. здоровья.',
  },
  bandage: {
    name: 'Бинт',
    icon: 5,
    grams: 100,
    effect: { health: 12 },
    description: 'Восстанавливает 12 ед. здоровья.',
  },
  antidote: {
    name: 'Антирад',
    icon: 6,
    grams: 120,
    effect: { radiation: -25 },
    description: 'Снижает облучение на 25 ед.',
  },
  can: {
    name: 'Консервы',
    icon: 7,
    grams: 400,
    effect: { food: 30 },
    description: 'Восстанавливают 30 ед. сытости.',
  },
  rounds: {
    name: 'Коробка патронов',
    icon: 8,
    grams: 12,
    size: [2, 1],
    description: 'Боезапас для основного оружия.',
  },
  shells: { name: 'Пачка патронов', icon: 9, grams: 8, description: 'Боезапас для дополнительного оружия.' },
  sausage: {
    name: 'Колбаса',
    icon: 10,
    grams: 300,
    effect: { food: 20 },
    description: 'Восстанавливает 20 ед. сытости.',
  },
  bread: {
    name: 'Хлеб',
    icon: 11,
    grams: 440,
    effect: { food: 15 },
    description: 'Восстанавливает 15 ед. сытости.',
  },
  pistol: {
    name: 'Пистолет',
    icon: 12,
    grams: 850,
    slot: 'sidearm',
    size: [1, 2],
    condition: 91,
    description: 'Дополнительное оружие. Боевая система в разработке.',
  },
  rifle: {
    name: 'Карабин',
    icon: 13,
    grams: 3200,
    slot: 'primary',
    size: [2, 4],
    condition: 52,
    description: 'Основное оружие. Боевая система в разработке.',
  },
  spark: {
    name: 'Артефакт «Огонёк»',
    icon: 14,
    grams: 230,
    slot: 'belt0',
    description: 'На поясе увеличивает защиту от жара. Подарок Маяка.',
  },
} satisfies Record<string, Spec>
export type Item = keyof typeof items
export const catalog: Record<Item, Spec> = items
export const ids = Object.keys(items) as Item[]
