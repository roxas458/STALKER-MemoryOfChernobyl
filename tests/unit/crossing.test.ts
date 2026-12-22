import { describe, it, expect } from 'vitest'
import { regular, loadout, bases, startPoint } from '../../packages/characters/src/index.ts'
import { authorization, input } from '../../packages/network/src/index.ts'
import {
  fallen,
  localStocks,
  starter,
  transfer,
  type Transfer,
  type Stock,
} from '../../packages/inventory/src/index.ts'
import { walkable } from '../../packages/world/src/index.ts'
import { converse } from '../../packages/dialogues/src/index.ts'
import { Life } from '../../packages/alife/src/index.ts'
import type { Save } from '../../packages/shared/src/index.ts'
import { Camera } from '../../apps/client/src/field/camera.ts'

describe('Полевой профиль', () => {
  it('сервер сам выдаёт припасы и проверяет очки, объединения и специализацию', () => {
    const base = regular()
    const registration = { mode: 'register', name: 'Рысь', portrait: 1, password: 'test-password-only' }
    const check = (fields: object) =>
      authorization.safeParse({ ...registration, origin: { ...base, ...fields } }).success
    expect(check({})).toBe(true)
    for (const fields of [
      { extras: ['kit', 'kit'] },
      { extras: ['kit', 'antidote', 'rounds', 'shells'] },
      { money: 20000 },
      { faction: 'sky' },
      { profession: 'unknown' },
    ])
      expect(check(fields)).toBe(false)
    const pack = loadout({ ...base, extras: ['kit', 'antidote'], faction: 'science', profession: 'medic' })
    expect(pack.stacks.kit?.count).toBe(8)
    expect(pack.stacks.antidote?.count).toBe(2)
    expect(pack.money).toBe(2750)
    for (const start of bases)
      for (let i = 0; i < 12; i++) expect(walkable(startPoint({ ...base, start }, i))).toBe(true)
    for (const point of Object.values(fallen)) expect(walkable(point)).toBe(true)
  })
  it('камера следует за игроком, допускает обзор и удерживает границы карты', () => {
    const cam = new Camera()
    const me = { x: 633, y: 507 }
    cam.resize(1040, 680, me, 20)
    expect(cam.project(520, 340)).toEqual(me)
    cam.pan(5000, 5000)
    cam.resize(1040, 680, me, 100)
    expect(cam.project(0, 0)).toEqual({ x: 0, y: 0 })
    cam.magnify(2)
    cam.follow()
    cam.resize(1040, 680, me, 5000)
    expect(cam.project(520, 340).x).toBeCloseTo(me.x)
  })
})
describe('Общие запасы', () => {
  it('передаёт остаток один раз, исключает дубли и сохраняет находки между запусками', () => {
    const life = new Life(0)
    const a = starter(),
      b = starter()
    const stock = life.stock('som')
    const cmd = { type: 'transfer', source: 'som', action: 'take', item: 'kit' } as const
    expect(transfer(a, stock, cmd)).toBeUndefined()
    expect(transfer(b, stock, cmd)).toBeTruthy()
    expect(a.stacks.kit?.count).toBe(5)
    expect(b.stacks.kit?.count).toBe(4)
    expect(transfer(b, stock, { ...cmd, item: 'all' })).toBeUndefined()
    expect(b.stacks.antidote?.count).toBe(1)
    expect(new Life(11000, life.save()).stock('som').goods).toEqual({})
  })
  it('отклоняет перегруз, подмену цен и попытку забрать весь товар бесплатно', () => {
    const stocks = localStocks()
    const pack = starter()
    const request: Transfer = { type: 'transfer', source: 'guide', action: 'take', item: 'all' }
    expect(transfer(pack, stocks.guide, request)).toBeTruthy()
    expect(input.safeParse({ ...request, price: 0 }).success).toBe(false)
    const huge: Stock = { funds: null, goods: { can: 300, kit: 2 } }
    expect(transfer(pack, huge, { ...request, source: 'som' })).toBeTruthy()
    expect(pack).toEqual(starter())
    expect(huge.goods.kit).toBe(2)
    expect(transfer(pack, stocks.guide, { ...request, item: 'kit', action: 'buy' })).toBeUndefined()
    expect(stocks.guide.funds).toBe(1930)
    expect(pack.money).toBe(2270)
    expect(transfer(pack, stocks.guide, { ...request, item: 'kit', action: 'sell' })).toBeUndefined()
    expect(pack.money + stocks.guide.funds).toBe(4200)
    expect(stocks.guide.goods.kit).toBe(2)
  })
})
it('две развязки расследования меняют эфир или дают право вступить в полевую группу', () => {
  const save: Save = { id: 'a', portrait: 1, name: 'Астра', x: 528, y: 532, visits: 2, stage: 'complete' }
  converse(save, 'guide', 'echo')
  expect(save.stage).toBe('trail')
  converse(save, 'courier', 'trace')
  expect(save.stage).toBe('reel')
  converse(save, 'watch', 'verify')
  expect(save.stage).toBe('decision')
  const copy = { ...save }
  converse(copy, 'operator', 'release')
  expect(copy.stage).toBe('broadcast')
  expect(converse(copy, 'operator').replies).toHaveLength(0)
  converse(save, 'operator', 'hide')
  expect(save.stage).toBe('archive')
  converse(save, 'operator', 'join')
  expect(save.side).toBe('sky')
  expect(save.stage).toBe('crew')
})
