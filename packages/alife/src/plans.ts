import type { Source, Stock } from '@moc/inventory'
import { dayLength, type NpcId, type Dispatch } from '@moc/shared'
import type { Stop } from './routes.ts'

export const minuteMs = 1000
export const activities = {
  sleep: 'Спит',
  meal: 'Ест',
  rest: 'Отдыхает',
  fire: 'Поддерживает огонь',
  welcome: 'Встречает путников',
  transmit: 'Передаёт сводку',
  repair: 'Проверяет антенну',
  load: 'Забирает батареи',
  unload: 'Сдаёт батареи',
  sort: 'Проверяет припасы',
  patrol: 'Осматривает пост',
} as const
type Job = keyof typeof activities
export type Resident = {
  rations?: number
  from: Stop
  to: Stop
  job: Job
  start: number
  arrival: number
  end: number
  energy: number
  satiety: number
  shift: number
}

export type LifeSave = {
  stocks?: Record<Source, Stock>
  version: 1
  wallMs: number
  time: number
  people: Record<NpcId, Resident>
  batteries: number
  cargo: number
  deliveries: number
  rounds: number
  transmissions: number
  journal: Dispatch[]
}
type Routine = { start: Stop; bed: Stop; break: Stop; off: number; wake: number; speed: number }
export const routines: Record<NpcId, Routine> = {
  guide: { start: 'camp', bed: 'bench', break: 'firewood', off: 23, wake: 5, speed: 30 },
  operator: { start: 'radio', bed: 'shelter', break: 'shelter', off: 1, wake: 7, speed: 34 },
  courier: { start: 'clearing', bed: 'depot', break: 'supper', off: 21, wake: 6, speed: 50 },
  watch: { start: 'yard', bed: 'bivouac', break: 'bivouac', off: 10, wake: 15, speed: 43 },
}
const checkpoints = ['west', 'east', 'ruins', 'west', 'lookout'] as const
const task = (to: Stop, job: Job, minutes: number) => ({ to, job, minutes })

// Select a destination only at decision points. Sleep has a fixed wake time;
// breaks depend on actual exertion, and the courier responds to the radio's stock.
export function plan(world: LifeSave, id: NpcId, who: Resident) {
  const routine = routines[id]
  const today = Math.floor(world.time / minuteMs) % dayLength
  const sinceOff = (today - routine.off * 60 + dayLength) % dayLength
  const offDuty = ((routine.wake - routine.off) * 60 + dayLength) % dayLength
  if (sinceOff < offDuty) return task(routine.bed, 'sleep', offDuty - sinceOff)
  if (who.satiety < 30) return task(routine.break, 'meal', 16)
  if (who.energy < 22) return task(routine.break, 'rest', 30)
  switch (id) {
    case 'guide':
      return who.shift % 2 ? task('firewood', 'fire', 17) : task('camp', 'welcome', 40)
    case 'operator':
      return !world.batteries || who.shift % 3 === 2
        ? task('mast', 'repair', 20)
        : task('radio', 'transmit', 35)
    case 'watch':
      return task(checkpoints[who.shift % checkpoints.length]!, 'patrol', 9)
    case 'courier':
      if (world.cargo) return task('relay', 'unload', 6)
      if (world.batteries <= 3) return task('depot', 'load', 7)
      return task('truck', 'sort', 25)
  }
}

const limit = (n: number) => Math.max(0, Math.min(100, n))
export function needs(who: Resident, time: number) {
  const transit = (Math.min(who.arrival, time) - who.start) / minuteMs
  const work = Math.max(0, time - who.arrival) / minuteMs
  const recovery = who.job === 'sleep' ? 0.42 : who.job === 'rest' ? 2.4 : who.job === 'meal' ? 0.8 : -0.18
  const food = who.job === 'meal' ? 5 : who.job === 'sleep' ? -0.06 : -0.21
  return {
    energy: limit(Math.round(who.energy - transit * 0.5 + work * recovery)),
    satiety: limit(Math.round(who.satiety - transit * 0.3 + work * food)),
  }
}

export function finish(world: LifeSave, id: NpcId) {
  const who = world.people[id]
  Object.assign(who, needs(who, world.time))
  const record = (text: string) => {
    world.journal.unshift({ minute: Math.floor(world.time / minuteMs), npc: id, text })
    if (world.journal.length > 24) world.journal.pop()
  }
  switch (who.job) {
    case 'sleep':
      who.rations = 3
      record('Заступает на смену.')
      return
    case 'meal':
      who.rations = Math.max(0, (who.rations ?? 3) - 1)
      return
    case 'rest':
      return
    case 'fire':
      record('Подбросил дров. Огонь виден с восточного берега.')
      break
    case 'transmit':
      if (world.batteries > 0) {
        world.batteries--
        world.transmissions++
        record(world.batteries ? 'Передала сводку с вышки.' : 'Передала сводку на последней батарее.')
      }
      break
    case 'load':
      world.cargo = 3
      record('Забрал на складе три батареи для Ивы.')
      break
    case 'unload':
      world.batteries += world.cargo
      world.cargo = 0
      world.deliveries++
      record('Доставил батареи на вышку. Запас — ' + world.batteries + '.')
      break
    case 'patrol':
      if (who.to === 'ruins') record('Проверил развалины на восточном берегу.')
      if (who.to === 'lookout') {
        world.rounds++
        record('Закончил обход. Снова на западном берегу.')
      }
      break
  }
  who.shift++
}
