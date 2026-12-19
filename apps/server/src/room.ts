import type { WebSocket, RawData } from 'ws'
import { converse, type Conversation } from '@moc/dialogues'
import { Walker, tickMs } from '@moc/engine'
import { arrange, catalog, reward } from '@moc/inventory'
import { input, type Event } from '@moc/network'
import { maxPlayers, protocolVersion } from '@moc/shared'
import { nearby } from '@moc/world'
import type { Character, Store } from './store.ts'

type Peer = {
  ws: WebSocket
  save: Character
  walker: Walker
  token: string
  chatAt: number
  walkAt: number
  replies?: Conversation
  pong: boolean
}

function send(p: Peer, event: Event) {
  if (p.ws.readyState !== 1) return
  if (p.ws.bufferedAmount > 262144) {
    p.ws.close(1013, 'Slow connection')
    return
  }
  p.ws.send(JSON.stringify(event))
}

function persist(store: Store, p: Peer) {
  const { x, y } = p.walker.actor
  store.persist(Object.assign(p.save, { x, y }))
}

export class Room {
  private peers = new Map<string, Peer>()
  private store: Store
  private timer: NodeJS.Timeout
  private ticks = 0

  get size() {
    return this.peers.size
  }

  constructor(store: Store) {
    this.store = store
    this.timer = setInterval(() => this.tick(), tickMs)
  }

  private detach(p: Peer) {
    if (this.peers.get(p.save.id) !== p) return
    this.peers.delete(p.save.id)
    persist(this.store, p)
  }

  disconnect(token: string) {
    for (const p of this.peers.values()) {
      if (p.token === token) {
        this.detach(p)
        p.ws.close(4001, 'Session closed')
      }
    }
  }

  join(ws: WebSocket, token?: string) {
    const saved = this.store.lookup(token)
    if (!saved || !token) {
      ws.close(4001, 'Login required')
      return
    }
    const previous = this.peers.get(saved.id)
    if (previous) {
      this.detach(previous)
      previous.ws.close(4009, 'Already connected elsewhere')
    }
    if (this.size >= maxPlayers) {
      ws.close(4013, 'Room full')
      return
    }
    const save = previous?.save ?? saved
    const peer: Peer = { ws, save, token, walker: new Walker(save), chatAt: 0, walkAt: 0, pong: true }
    this.peers.set(save.id, peer)
    send(peer, { type: 'hello', version: protocolVersion, id: save.id })

    send(peer, { type: 'inventory', pack: save.pack })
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
      this.handle(peer, raw, now)
    })
    ws.on('pong', () => {
      peer.pong = true
    })
    ws.on('close', () => this.detach(peer))
    ws.on('error', () => {
      this.detach(peer)
      ws.terminate()
    })
  }

  private handle(p: Peer, raw: RawData, now: number) {
    const fail = (message: string) => send(p, { type: 'error', message })
    let request: unknown
    try {
      request = JSON.parse(raw.toString())
    } catch {
      return fail('Некорректное сообщение')
    }
    const parsed = input.safeParse(request)
    if (!parsed.success) return fail('Команда отклонена')
    const command = parsed.data
    switch (command.type) {
      case 'pack': {
        const problem = arrange(p.save.pack, command)
        if (problem) return fail(problem)
        persist(this.store, p)
        const message = command.target === 'use' ? 'Использовано · ' + catalog[command.item].name : undefined
        send(p, { type: 'inventory', pack: p.save.pack, message })
        break
      }
      case 'steer':
        p.walker.steer(command.x, command.y, now)
        break
      case 'walk':
        if (now < p.walkAt) return
        p.walkAt = now + 140
        if (!p.walker.walkTo({ x: command.x, y: command.y })) fail('Туда не пройти')
        break
      case 'talk': {
        if (nearby(p.walker.actor) !== command.npc) return fail('Подойди ближе')
        if (
          command.answer &&
          (p.replies?.npc !== command.npc ||
            !p.replies.replies.some((answer) => answer.id === command.answer))
        )
          return fail('Ответ недоступен')
        p.walker.steer()
        const history = p.save.logs[command.npc]
        const choice = p.replies?.replies.find((r) => r.id === command.answer)
        if (choice) history.push({ speaker: 'player', text: choice.text })
        const old = p.save.stage
        p.replies = converse(p.save, command.npc, command.answer)
        history.push({ speaker: 'npc', text: p.replies.line })
        if (history.length > 40) history.splice(0, history.length - 40)
        if (old === 'return' && p.save.stage === 'complete') {
          reward(p.save.pack)
          send(p, { type: 'inventory', pack: p.save.pack })
        }
        persist(this.store, p)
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

  private tick() {
    this.ticks++
    if (this.ticks % 12000 === 0) this.store.prune()
    if (!this.size) return
    const now = Date.now()
    for (const p of this.peers.values()) {
      if (this.ticks % 400 === 0) {
        if (!p.pong) {
          p.ws.terminate()
          continue
        }
        if (!this.store.lookup(p.token)) {
          this.disconnect(p.token)
          continue
        }
        p.pong = false
        p.ws.ping()
      }
      p.walker.tick(now)
      if (p.replies && nearby(p.walker.actor) !== p.replies.npc) p.replies = undefined
      if (this.ticks % 40 === 0 && (p.walker.actor.x !== p.save.x || p.walker.actor.y !== p.save.y))
        persist(this.store, p)
    }
    const actors = Array.from(this.peers.values(), (p) => p.walker.actor)
    for (const p of this.peers.values())
      send(p, { type: 'state', actors, stage: p.save.stage, destination: p.walker.destination })
  }

  stop() {
    clearInterval(this.timer)
    for (const p of this.peers.values()) {
      this.detach(p)
      p.ws.close(1001, 'Server shutting down')
    }
  }
}
