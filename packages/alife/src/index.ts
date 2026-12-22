import { localStocks, type Source, type Stock } from '@moc/inventory'
import { npcIds, type NpcId, type Positions, type Report, type Duty } from '@moc/shared'
import { activities, finish, minuteMs, needs, plan, routines, type LifeSave, type Resident } from './plans.ts'
import { position, stops, travelTime } from './routes.ts'
export type { LifeSave }
export { minuteMs }

function group<T>(create: (id: NpcId) => T): Record<NpcId, T> {
  return {
    guide: create('guide'),
    operator: create('operator'),
    courier: create('courier'),
    watch: create('watch'),
  }
}

function assign(world: LifeSave, id: NpcId) {
  const who = world.people[id]
  const { to, job, minutes } = plan(world, id, who)
  const from = who.to
  const start = world.time
  const arrival = start + travelTime(from, to, routines[id].speed)
  const end =
    job === 'sleep'
      ? Math.max(arrival + 1, (Math.floor(start / minuteMs) + minutes) * minuteMs)
      : arrival + minutes * minuteMs
  Object.assign(who, { from, to, job, start, arrival, end })
}

function startDay(wallMs: number): LifeSave {
  const time = 430 * minuteMs
  const world: LifeSave = {
    version: 1,
    time,
    wallMs,
    batteries: 2,
    cargo: 0,
    rounds: 0,
    deliveries: 0,
    transmissions: 0,
    journal: [{ npc: 'operator', minute: 430, text: 'Вышка на связи. Осталось две батареи.' }],
    people: group<Resident>((id) => ({
      from: routines[id].start,
      to: routines[id].start,
      job: 'rest',
      start: time,
      arrival: time,
      end: time,
      energy: 92,
      satiety: 86,
      shift: 0,
    })),
  }
  for (const id of npcIds) assign(world, id)
  return world
}

// Time advances through decisions, not through a replay of animation ticks.
// Replaying elapsed wall time uses exactly the same transitions as a populated room.
export class Life {
  private state: LifeSave
  private held = new Set<NpcId>()
  constructor(now: number, save?: LifeSave) {
    if (save && save.version !== 1) throw new Error('Неизвестный формат мира')
    this.state = save ?? startDay(now)
    this.advance(now)
  }
  save(): LifeSave {
    return structuredClone(this.state)
  }

  advance(now: number, holds: Partial<Record<NpcId, number>> = {}) {
    const w = this.state
    if (now < w.wallMs) return
    const target = w.time + now - w.wallMs
    this.held.clear()
    // Pause only the person in a conversation. Holds expire and are never restored after a reboot.
    for (const id of npcIds) {
      const expires = holds[id]
      if (expires === undefined) continue
      const delay = Math.max(0, Math.min(expires, now) - w.wallMs)
      if (expires > now) this.held.add(id)
      const who = w.people[id]
      who.start += delay
      who.arrival += delay
      who.end += delay
    }
    for (;;) {
      let next: NpcId = 'guide'
      for (const id of npcIds) if (w.people[id].end < w.people[next].end) next = id
      if (w.people[next].end > target) break
      w.time = w.people[next].end
      finish(w, next)
      assign(w, next)
    }
    w.time = target
    w.wallMs = now
  }

  positions(): Positions {
    return group((id) => {
      const who = this.state.people[id]
      const progress =
        this.state.time >= who.arrival ? 1 : (this.state.time - who.start) / (who.arrival - who.start)
      const pose = position(who.from, who.to, progress)
      if (this.held.has(id)) pose.moving = false
      return pose
    })
  }
  duty(id: NpcId): Duty {
    const w = this.state,
      who = w.people[id]
    const travelling = w.time < who.arrival
    const action = travelling ? (who.job === 'unload' ? 'Несёт батареи' : 'В пути') : activities[who.job]
    return {
      ...needs(who, w.time),
      inventory: [
        {
          guide: 'Карта переправы',
          courier: 'Почтовая сумка',
          watch: 'Ключи от будки',
          operator: 'Кассетный магнитофон',
        }[id],
        'Пайки ×' + (who.rations ?? 3),
        ...(id === 'courier' && w.cargo ? ['Батареи ×' + w.cargo] : []),
        ...(id === 'operator' ? ['Батареи ×' + w.batteries] : []),
      ],
      action,
      place: stops[who.to].name,
      travelling,
      until: Math.ceil((travelling ? who.arrival : who.end) / minuteMs),
    }
  }
  stock(id: Source): Stock {
    this.state.stocks ??= localStocks()
    return this.state.stocks[id]
  }
  bulletin(broadcast: boolean) {
    const w = this.state
    if (broadcast && w.batteries > 0) {
      w.batteries--
      w.transmissions++
    }
    w.journal.unshift({
      npc: 'operator',
      minute: this.minute,
      text: broadcast
        ? 'По всем каналам КПК передано предупреждение об эхе у моста.'
        : 'Получена запечатанная посылка для полевой группы.',
    })
    w.journal.length = Math.min(24, w.journal.length)
  }
  get minute() {
    return Math.floor(this.state.time / minuteMs)
  }
  report(): Report {
    const { batteries, deliveries, rounds, transmissions, journal } = this.state
    return {
      minute: this.minute,
      duties: group((id) => this.duty(id)),
      journal: journal.slice(0, 12),
      batteries,
      deliveries,
      rounds,
      transmissions,
    }
  }
}
