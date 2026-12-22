import { describe, it, expect } from 'vitest'
import { Life, minuteMs } from '../../packages/alife/src/index.ts'
import { dayLength, npcIds, distance } from '../../packages/shared/src/index.ts'
import { walkable } from '../../packages/world/src/index.ts'

const day = dayLength * minuteMs
describe('Часы переправы', () => {
  it('воспроизводит пропущенные дни с теми же решениями, что и при подключённых игроках', () => {
    const live = new Life(0)
    const offline = new Life(0)
    offline.advance(12345)
    const rebooted = new Life(2 * day, JSON.parse(JSON.stringify(offline.save())))
    for (let t = 0; t <= 2 * day; t += 100) live.advance(t)
    expect(rebooted.save()).toEqual(live.save())
    expect(rebooted.positions()).toEqual(live.positions())
    rebooted.advance(10)
    expect(rebooted.report()).toEqual(live.report())
  })
  it('проводит смену, доставляет батареи через мост и учитывает расход на каждый сеанс связи', () => {
    const life = new Life(0)
    let crossed = false
    const jobs = new Set<string>()
    let prev = life.positions()
    for (let t = 0; t <= day; t += 200) {
      life.advance(t)
      const positions = life.positions()
      for (const id of npcIds) {
        const p = positions[id]
        if (!walkable(p) || distance(p, prev[id]) > 10.01) throw new Error('Путь прерван у ' + id + ' в ' + t)
        if (id === 'courier' && p.x >= 822 && p.x <= 1104) crossed = true
      }
      prev = positions
      if (t % 5000 === 0) {
        const save = life.save()
        for (const who of Object.values(save.people)) jobs.add(who.job)
        expect(save.batteries).toBe(2 + 3 * save.deliveries - save.transmissions)
        expect(save.batteries).toBeGreaterThanOrEqual(0)
      }
    }
    for (const job of ['sleep', 'meal', 'rest', 'patrol', 'load', 'unload', 'transmit'])
      expect(jobs.has(job)).toBe(true)
    const report = life.report()
    expect(crossed).toBe(true)
    expect(report.rounds).toBeGreaterThan(0)
    expect(report.deliveries).toBeGreaterThan(0)
    expect(report.transmissions).toBeGreaterThan(2)
    expect(report.journal).toHaveLength(12)
  })
  it('разговор останавливает только собеседника и имеет предел по времени', () => {
    const life = new Life(0)
    life.advance(300)
    const before = life.positions()
    life.advance(1300, { courier: 2300 })
    expect(life.positions().courier).toEqual({ ...before.courier, moving: false })
    expect(life.positions().watch).not.toEqual(before.watch)
    life.advance(2800, { courier: 2300 })
    const after = life.positions().courier
    expect(after.moving).toBe(true)
    const ref = new Life(0)
    ref.advance(800)
    expect(after).toEqual(ref.positions().courier)
  })
})
