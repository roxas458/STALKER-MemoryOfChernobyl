import type { WebSocket, RawData } from 'ws'
import { converse, type Conversation } from '@moc/dialogues'
import { Walker, tickMs } from '@moc/engine'
import {
  arrange,
  catalog,
  reward,
  fallen,
  isFallen,
  searchRange,
  transfer,
  type Source,
} from '@moc/inventory'
import { input, type Event, type Input } from '@moc/network'
import { Life } from '@moc/alife'
import { maxPlayers, protocolVersion, distance, type Positions, type NpcId } from '@moc/shared'
import { talkRange } from '@moc/world'
import type { Character, Store } from './store.ts'

type Peer = {
  ws: WebSocket
  save: Character
  walker: Walker
  following?: Source
  viewing?: Source
  token: string
  chatAt: number
  walkAt: number
  replies?: Conversation
  pong: boolean
  lastFrame?: string
  holdUntil?: number
}

function send(p: Peer, event: Event) {
  if (p.ws.readyState !== 1) return
  if (p.ws.bufferedAmount > 262144) {
    p.ws.close(1013, 'Slow connection')
    return
  }
  const data = JSON.stringify(event)
  if (event.type === 'state') {
    if (p.lastFrame === data) return
    p.lastFrame = data
  }
  p.ws.send(data)
}

function persist(store: Store, p: Peer) {
  const { x, y } = p.walker.actor
  return store.persist(Object.assign(p.save, { x, y }))
}

function reportSaveError() {
  console.error('Ошибка фонового сохранения комнаты')
}

export class Room {
  private life: Life
  private clock: () => number
  private positions: Positions
  private lastReport = -1
  private closing = false
  private peers = new Map<string, Peer>()
  private store: Store
  private timer: NodeJS.Timeout
  private ticks = 0

  get size() {
    return this.peers.size
  }

  constructor(store: Store, life: Life, clock: () => number) {
    this.life = life
    this.clock = clock
    this.positions = life.positions()
    this.store = store
    this.timer = setInterval(() => this.tick(), tickMs)
  }

  private async detach(p: Peer) {
    if (this.peers.get(p.save.id) !== p) return
    this.peers.delete(p.save.id)
    await persist(this.store, p)
  }

  snapshot(id: string) {
    const p = this.peers.get(id)
    if (!p) return
    const { x, y } = p.walker.actor
    return { ...p.save, x, y }
  }

  async disconnect(token: string) {
    for (const p of this.peers.values()) {
      if (p.token === token) {
        p.ws.close(4001, 'Session closed')
        await this.detach(p)
      }
    }
  }

  async join(ws: WebSocket, token?: string) {
    ws.on('error', () => ws.terminate())
    const saved = await this.store.lookup(token)
    if (this.closing || ws.readyState !== 1) {
      ws.close()
      return
    }
    if (!saved || !token) {
      ws.close(4001, 'Login required')
      return
    }
    const previous = this.peers.get(saved.id)
    if (previous) {
      void this.detach(previous).catch(reportSaveError)
      previous.ws.close(4009, 'Already connected elsewhere')
    }
    if (this.size >= maxPlayers) {
      ws.close(4013, 'Room full')
      return
    }
    const save = previous?.save ?? saved
    const peer: Peer = {
      ws,
      save,
      token,
      walker: new Walker(save, save.origin.profession === 'guide'),
      chatAt: 0,
      walkAt: 0,
      pong: true,
    }
    if (!this.size) this.advance()
    this.peers.set(save.id, peer)
    send(peer, { type: 'hello', version: protocolVersion, id: save.id, origin: save.origin })

    send(peer, { type: 'inventory', pack: save.pack })
    send(peer, { type: 'report', report: this.life.report() })
    let processing = Promise.resolve()
    let budget = 32
    let at = Date.now()
    ws.on('message', (raw, binary) => {
      if (binary || this.peers.get(save.id) !== peer) return
      const now = Date.now()
      budget = Math.min(32, budget + (now - at) / 50) - 1
      at = now
      if (budget < 0) {
        ws.close(1008, 'Rate limit')
        return
      }
      processing = processing
        .then(async () => {
          if (this.peers.get(save.id) === peer) await this.handle(peer, raw, now)
        })
        .catch(() => ws.close(1011, 'Storage unavailable'))
    })
    ws.on('pong', () => {
      peer.pong = true
    })
    ws.on('close', () => {
      void this.detach(peer).catch(reportSaveError)
    })
  }

  private async handle(p: Peer, raw: RawData, now: number) {
    const fail = (message: string) => send(p, { type: 'error', message })
    let request: unknown
    try {
      request = JSON.parse(raw.toString())
    } catch {
      return fail('Некорректное сообщение')
    }
    const parsed = input.safeParse(request)
    if (!parsed.success) return fail('Команда отклонена')
    return this.execute(p, parsed.data, now)
  }

  private async execute(p: Peer, command: Input, now: number) {
    const fail = (message: string) => send(p, { type: 'error', message })
    switch (command.type) {
      case 'approach': {
        p.viewing = undefined
        p.replies = undefined
        p.following = command.source
        p.walker.steer()
        break
      }
      case 'pack': {
        const problem = arrange(p.save.pack, command)
        if (problem) return fail(problem)
        await persist(this.store, p)
        const message = command.target === 'use' ? 'Использовано · ' + catalog[command.item].name : undefined
        send(p, { type: 'inventory', pack: p.save.pack, message })
        break
      }
      case 'open': {
        p.following = undefined
        const id = command.source
        if (isFallen(id)) {
          if (distance(p.walker.actor, fallen[id]) > searchRange) return fail('Подойди ближе')
          p.walker.steer()
          p.replies = undefined
        } else if (p.replies?.npc !== id || distance(p.walker.actor, this.positions[id]) > talkRange)
          return fail('Сначала заговори с персонажем')
        p.viewing = id
        send(p, { type: 'listing', listing: { source: id, stock: this.life.stock(id) } })
        break
      }
      case 'leave':
        p.viewing = undefined
        break
      case 'transfer': {
        const id = command.source
        if (p.viewing !== id) return fail('Сначала открой рюкзак')
        if (
          isFallen(id)
            ? distance(p.walker.actor, fallen[id]) > searchRange
            : p.replies?.npc !== id || distance(p.walker.actor, this.positions[id]) > talkRange
        )
          return fail('Подойди ближе')
        const stock = this.life.stock(id)
        const error = transfer(p.save.pack, stock, command)
        if (error) return fail(error)
        const message =
          command.action === 'buy' ? 'Куплено' : command.action === 'sell' ? 'Продано' : 'Получено'
        for (const other of this.peers.values())
          if (other.viewing === id) send(other, { type: 'listing', listing: { source: id, stock } })
        await Promise.all([persist(this.store, p), this.store.saveWorld(this.life.save())])
        send(p, {
          type: 'inventory',
          pack: p.save.pack,
          message: message + ' · ' + (command.item === 'all' ? 'все предметы' : catalog[command.item].name),
        })
        break
      }
      case 'bye':
        p.viewing = undefined
        p.replies = undefined
        break
      case 'steer':
        p.following = undefined
        p.replies = undefined
        p.walker.steer(command.x, command.y, now)
        break
      case 'walk':
        if (!p.following && now < p.walkAt) return
        p.following = undefined
        p.replies = undefined
        p.walkAt = now + 140
        if (!p.walker.walkTo({ x: command.x, y: command.y })) fail('Туда не пройти')
        break
      case 'talk': {
        p.following = undefined
        if (distance(p.walker.actor, this.positions[command.npc]) > talkRange) return fail('Подойди ближе')
        if (
          command.answer &&
          (p.replies?.npc !== command.npc ||
            !p.replies.replies.some((answer) => answer.id === command.answer))
        )
          return fail('Ответ недоступен')
        p.walker.steer()
        const history = (p.save.logs[command.npc] ??= [])
        const choice = p.replies?.replies.find((r) => r.id === command.answer)
        if (choice) history.push({ speaker: 'player', text: choice.text })
        const old = p.save.stage
        p.holdUntil = this.clock() + 120000
        p.replies = converse(p.save, command.npc, command.answer, this.life.report())
        history.push({
          speaker: 'npc',
          text: p.replies.line,
          task: old !== p.save.stage ? p.save.stage : undefined,
        })
        if (history.length > 40) history.splice(0, history.length - 40)
        if (old === 'return' && p.save.stage === 'complete') {
          reward(p.save.pack)
          send(p, { type: 'inventory', pack: p.save.pack })
        }
        if (old === 'decision' && (p.save.stage === 'broadcast' || p.save.stage === 'archive')) {
          const broadcast = p.save.stage === 'broadcast'
          p.save.pack.money += broadcast ? 450 : 250
          this.life.bulletin(broadcast)
          this.lastReport = -1
          send(p, { type: 'inventory', pack: p.save.pack })
        }
        if (p.save.stage === 'crew') p.walker.actor.side = 'sky'
        await persist(this.store, p)
        send(p, { type: 'conversation', dialogue: { ...p.replies, history }, stage: p.save.stage })
        break
      }
      case 'say':
        if (now < p.chatAt) return fail('Подожди секунду')
        p.chatAt = now + 1000
        for (const other of this.peers.values())
          send(other, {
            type: 'chat',
            line: { author: p.save.name, text: command.text, time: now },
          })
    }
  }

  private advance() {
    const holds: Partial<Record<NpcId, number>> = {}
    for (const p of this.peers.values()) {
      if (!p.replies || !p.holdUntil) continue
      const id = p.replies.npc
      holds[id] = Math.max(holds[id] ?? 0, p.holdUntil)
    }
    this.life.advance(this.clock(), holds)
    this.positions = this.life.positions()
  }

  // Resolve arrival against the same positions as the conversation range check.
  // A slow frame or connection must not lose a courier who has walked past.
  private follow(p: Peer, now: number) {
    const id = p.following
    if (!id) return
    const target = isFallen(id) ? fallen[id] : this.positions[id]
    const range = isFallen(id) ? searchRange : talkRange
    if (distance(p.walker.actor, target) <= range - 4) {
      p.following = undefined
      const action: Input = isFallen(id) ? { type: 'open', source: id } : { type: 'talk', npc: id }
      void this.execute(p, action, now).catch(() => p.ws.close(1011, 'Storage unavailable'))
      return
    }
    const last = p.walker.destination
    if (now < p.walkAt || (last && distance(last, target) < 24)) return
    p.walkAt = now + 350
    if (!p.walker.walkTo({ x: target.x, y: target.y }) && !('moving' in target && target.moving)) {
      p.following = undefined
      send(p, { type: 'error', message: 'Туда не пройти' })
    }
  }

  private tick() {
    this.ticks++
    if (this.ticks % 12000 === 0) void this.store.prune().catch(reportSaveError)
    if (!this.size && this.ticks % 20 !== 0) return
    this.advance()
    if (this.ticks % 300 === 0) void this.store.saveWorld(this.life.save()).catch(reportSaveError)
    if (!this.size) return
    if (this.life.minute !== this.lastReport) {
      this.lastReport = this.life.minute
      const report = this.life.report()
      for (const p of this.peers.values()) send(p, { type: 'report', report })
    }
    const now = Date.now()
    for (const p of this.peers.values()) {
      if (this.ticks % 400 === 0) {
        if (!p.pong) {
          p.ws.terminate()
          continue
        }
        void this.store
          .lookup(p.token)
          .then(async (save) => {
            if (!save) await this.disconnect(p.token)
          })
          .catch(() => p.ws.close(1011, 'Storage unavailable'))
        p.pong = false
        p.ws.ping()
      }
      this.follow(p, now)
      p.walker.tick(now)
      if (p.viewing) {
        const id = p.viewing
        if (
          isFallen(id)
            ? distance(p.walker.actor, fallen[id]) > searchRange
            : distance(p.walker.actor, this.positions[id]) > talkRange
        ) {
          p.viewing = undefined
          send(p, { type: 'listing' })
        }
      }
      if (p.replies && distance(p.walker.actor, this.positions[p.replies.npc]) > talkRange)
        p.replies = undefined
      if (this.ticks % 40 === 0 && (p.walker.actor.x !== p.save.x || p.walker.actor.y !== p.save.y))
        void persist(this.store, p).catch(reportSaveError)
    }
    const actors = Array.from(this.peers.values(), (p) => p.walker.actor)
    for (const p of this.peers.values())
      send(p, {
        type: 'state',
        positions: this.positions,
        actors,
        stage: p.save.stage,
        destination: p.walker.destination,
      })
  }

  async stop() {
    this.closing = true
    clearInterval(this.timer)
    this.advance()
    const writes = [...this.peers.values()].map((p) => {
      p.ws.close(1001, 'Server shutting down')
      return this.detach(p)
    })
    await Promise.all([...writes, this.store.saveWorld(this.life.save())])
  }
}
