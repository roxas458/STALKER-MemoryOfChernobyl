import { describe, expect, it } from 'vitest'
import { route, tickMs, Walker } from '../../packages/engine/src/index.ts'
import { nearby, npcs, spawns, walkable } from '../../packages/world/src/index.ts'
import { converse } from '../../packages/dialogues/src/index.ts'
import type { Save } from '../../packages/shared/src/index.ts'

const player = (): Save => ({
  ...spawns[0]!,
  id: 'p',
  name: 'Вьюн',
  portrait: 0,
  stage: 'arrival',
  visits: 0,
})

describe('Переправа', () => {
  it('все стартовые позиции проходимы и находятся в пределах разговора с проводником', () => {
    for (const point of spawns) {
      expect(walkable(point)).toBe(true)
      expect(nearby(point)).toBe('guide')
    }
  })
  it('пропускает на другой берег только по настилу и позволяет вернуться', () => {
    const walker = new Walker(player())
    expect(route(walker.actor, { x: 900, y: 145 })).toHaveLength(0)
    for (const goal of [npcs.operator, npcs.guide]) {
      expect(walker.walkTo(goal)).toBe(true)
      for (let t = 0; walker.destination && t < 15000; t += tickMs) {
        walker.tick(t)
        expect(walkable(walker.actor)).toBe(true)
        if (walker.actor.x >= 825 && walker.actor.x <= 1090) {
          expect(walker.actor.y).toBeGreaterThan(485)
          expect(walker.actor.y).toBeLessThan(530)
        }
      }
      expect(walker.actor.x).toBeCloseTo(goal.x)
      expect(walker.actor.y).toBeCloseTo(goal.y)
    }
  })
  it('не ускоряет персонажа по диагонали и останавливает без новых команд', () => {
    const save = player(),
      w = new Walker(save)
    w.steer(1, 1, 1)
    w.tick(20)
    const { x, y } = w.actor
    expect(Math.hypot(x - save.x, y - save.y)).toBeCloseTo(5.15)
    w.tick(600)
    expect(w.actor).toMatchObject({ x, y, moving: false })
  })
  it('помнит встречи и прохождение поручения', () => {
    const save = player()
    const first = converse(save, 'guide')
    expect(converse(save, 'guide').line).not.toEqual(first.line)
    converse(save, 'guide', 'accept')
    converse(save, 'operator', 'listen')
    converse(save, 'guide', 'deliver')
    expect(save.stage).toBe('complete')
    expect(converse(save, 'guide').line).toContain(save.name)
  })
})
