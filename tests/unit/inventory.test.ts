import { describe, expect, it } from 'vitest'
import {
  arrange,
  columns,
  equipped,
  protection,
  reward,
  rows,
  starter,
  weight,
  type Pack,
  type PackCommand,
} from '../../packages/inventory/src/index.ts'
import { input } from '../../packages/network/src/index.ts'

const action = (pack: Pack, item: PackCommand['item'], target: PackCommand['target']) =>
  arrange(pack, { type: 'pack', item, target })

describe('Инвентарь', () => {
  it('считает общий вес с экипировкой, учитывает занимаемые ячейки и границы каждой строки', () => {
    const pack = starter()
    expect(weight(pack)).toBe(18200)
    expect(pack.money).toBe(2500)
    const original = structuredClone(pack)
    for (const target of [2, 6, 8, 13, -1, columns * rows - 2, 2.4, 'vest'] as const) {
      expect(action(pack, 'mask', target)).toBeTruthy()
      expect(pack).toEqual(original)
    }
    expect(action(pack, 'mask', 14)).toBeUndefined()
    expect(equipped(pack, 'mask')).toBeUndefined()
    expect(protection(pack)[0]).toBe(0)
    for (const cell of [14, 15, 21, 22]) expect(action(pack, 'kit', cell)).toBeTruthy()
    expect(action(pack, 'mask', 'toggle')).toBeUndefined()
    expect(protection(pack)[0]).toBeGreaterThan(0)
    expect(pack).toEqual(original)
  })

  it('закрепляет расходник без лишней копии и не тратит его при полном здоровье', () => {
    const pack = starter()
    expect(action(pack, 'rifle', 'F4')).toBeTruthy()
    expect(action(pack, 'kit', 'F2')).toBeUndefined()
    expect(pack.quick).toEqual(['bandage', 'kit', 'antidote', 'can'])
    expect(action(pack, 'kit', 'use')).toBeUndefined()
    expect(pack.health).toBe(100)
    expect(action(pack, 'kit', 'use')).toBeTruthy()
    expect(pack.stacks.kit?.count).toBe(3)
    expect(weight(pack)).toBe(18000)
    expect(action(pack, 'bread', 'F4')).toBeUndefined()
    expect(action(pack, 'bread', 'use')).toBeUndefined()
    expect(pack.food).toBe(79)
    expect(pack.stacks.bread).toBeUndefined()
    expect(action(pack, 'bread', 'use')).toBeTruthy()
  })

  it('проверяет жилет и оба контейнера при экипировке награды', () => {
    const pack = starter()
    expect(action(pack, 'antidote', 'use')).toBeTruthy()
    expect(action(pack, 'vest', 'toggle')).toBeUndefined()
    reward(pack)
    expect(pack.money).toBe(2850)
    expect(weight(pack)).toBe(18550)
    expect(action(pack, 'antidote', 'use')).toBeUndefined()
    expect(pack.radiation).toBe(0)
    expect(action(pack, 'spark', 'belt1')).toBeTruthy()
    expect(action(pack, 'vest', 'toggle')).toBeUndefined()
    const base = protection(pack)[6]!
    expect(action(pack, 'spark', 'toggle')).toBeUndefined()
    expect(equipped(pack, 'belt0')).toBe('spark')
    expect(action(pack, 'spark', 'belt1')).toBeUndefined()
    expect(equipped(pack, 'belt1')).toBe('spark')
    expect(protection(pack)[6]).toBe(base + 30)
    expect(action(pack, 'vest', 'toggle')).toBeTruthy()
    expect(action(pack, 'spark', 'toggle')).toBeUndefined()
    expect(protection(pack)[6]).toBe(base)
    expect(action(pack, 'vest', 'toggle')).toBeUndefined()
  })

  it('не принимает от клиента количество, чужие предметы или недоступные слоты', () => {
    const valid = { type: 'pack', item: 'kit', target: 0 }
    expect(input.safeParse(valid).success).toBe(true)
    for (const props of [
      { count: 99 },
      { money: 9999 },
      { item: 'other' },
      { target: columns * rows },
      { target: 'belt2' },
    ])
      expect(input.safeParse({ ...valid, ...props }).success).toBe(false)
  })
})
