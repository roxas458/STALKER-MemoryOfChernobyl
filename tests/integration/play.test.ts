import { Life } from '../../packages/alife/src/index.ts'
import { Store } from '../../apps/server/src/store.ts'
import { expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WebSocket } from 'ws'
import type { Event } from '../../packages/network/src/index.ts'
import { makeApp } from '../../apps/server/src/app.ts'

function waitFor<T extends Event['type']>(socket: WebSocket, type: T, timeoutMs = 2500) {
  return new Promise<Extract<Event, { type: T }>>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Нет события ' + type)), timeoutMs)
    function receive(data: Buffer) {
      const event = JSON.parse(data.toString())
      if (event.type !== type) return
      clearTimeout(timeout)
      socket.off('message', receive)
      resolve(event)
    }
    socket.on('message', receive)
  })
}

it('синхронизирует двух игроков, проверяет команды и сохраняет состояние после перезапуска', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'moc-'))
  const file = join(dir, 'test.sqlite')
  let app = await makeApp(file)
  let url = await app.listen({ port: 0, host: '127.0.0.1' })
  const auth = (name: string, password = 'example-test-password', mode = 'register') =>
    app.inject({
      method: 'POST',
      url: '/api/auth',
      payload: { mode, name, password, ...(mode === 'register' ? { portrait: 1 } : {}) },
    })
  const connect = (cookie: string) =>
    new WebSocket(url.replace('http', 'ws') + '/api/world', { headers: { cookie } })
  try {
    if (!process.env.CODEX_PREVIEW_HOST)
      expect((await app.inject({ url: '/' })).headers['x-frame-options']).toBe('DENY')
    const a = await auth('Сокол')
    const one = a.cookies[0]!
    const cookie = one.name + '=' + one.value
    expect(one.httpOnly).toBe(true)
    expect((await auth('сокол')).statusCode).toBe(409)
    expect((await auth('Сокол', 'invalid-password', 'login')).statusCode).toBe(401)
    const denied = connect('')
    expect(await new Promise((resolve) => denied.on('close', resolve))).toBe(4001)
    const player = connect(cookie)
    const initial = waitFor(player, 'inventory')
    await waitFor(player, 'hello')
    expect((await initial).pack.stacks.kit?.count).toBe(4)
    const two = (await auth('Ворон')).cookies[0]!
    const other = connect(two.name + '=' + two.value)
    const peers = await waitFor(other, 'state')
    expect(peers.actors.map((p) => p.name)).toEqual(['Сокол', 'Ворон'])
    const send = (payload: object) => player.send(JSON.stringify(payload))
    const privateEvents: string[] = []
    other.on('message', (data) => {
      const event: Event = JSON.parse(data.toString())
      if (event.type === 'inventory' || event.type === 'conversation') privateEvents.push(event.type)
    })
    expect(peers.actors[0]).not.toHaveProperty('pack')
    send({ type: 'pack', item: 'kit', target: 'use', count: 200 })
    await waitFor(player, 'error')
    send({ type: 'pack', item: 'kit', target: 'use' })
    const used = await waitFor(player, 'inventory')
    expect(used.pack.stacks.kit?.count).toBe(3)
    expect(used.pack.health).toBe(100)
    send({ type: 'talk', npc: 'operator' })
    expect((await waitFor(player, 'error')).message).toContain('ближе')
    send({ type: 'talk', npc: 'guide', answer: 'deliver' })
    expect((await waitFor(player, 'error')).message).toContain('недоступен')
    send({ type: 'talk', npc: 'guide' })
    await waitFor(player, 'conversation')
    send({ type: 'talk', npc: 'guide', answer: 'accept' })
    const accepted = await waitFor(player, 'conversation')
    expect(accepted.stage).toBe('transmitter')
    expect(accepted.dialogue.history.map((line) => line.speaker)).toEqual(['npc', 'player', 'npc'])
    send({ type: 'talk', npc: 'guide', answer: 'accept' })
    expect((await waitFor(player, 'error')).message).toContain('недоступен')
    send({ type: 'say', text: 'Приём!' })
    expect((await waitFor(other, 'chat')).line).toMatchObject({ text: 'Приём!', author: 'Сокол' })
    send({ type: 'steer', x: 999, y: 0 })
    await waitFor(player, 'error')
    send({ type: 'steer', x: 1, y: 0 })
    await waitFor(other, 'state')
    const snapshot = await waitFor(other, 'state')
    expect(snapshot.actors[0]!.x).toBeGreaterThan(peers.actors[0]!.x)
    expect(snapshot.actors[1]!.x).toEqual(peers.actors[1]!.x)
    expect(privateEvents).toEqual([])
    await app.close()
    app = await makeApp(file)
    url = await app.listen({ port: 0, host: '127.0.0.1' })
    const restored = connect(cookie)
    const inventory = waitFor(restored, 'inventory')
    const state = await waitFor(restored, 'state')
    expect((await inventory).pack).toEqual(used.pack)
    restored.send(JSON.stringify({ type: 'talk', npc: 'guide' }))
    const after = await waitFor(restored, 'conversation')
    expect(after.dialogue.history.slice(0, -1)).toEqual(accepted.dialogue.history)
    expect(state.stage).toBe('transmitter')
    expect(state.actors[0]!.x).toBeGreaterThanOrEqual(snapshot.actors[0]!.x)
    const logout = app.inject({ method: 'POST', url: '/api/logout', headers: { cookie } })
    expect(await new Promise((resolve) => restored.on('close', resolve))).toBe(4001)
    expect((await logout).statusCode).toBe(204)
    expect((await app.inject({ url: '/api/session', headers: { cookie } })).json().player).toBeNull()
  } finally {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
}, 15000)

it('принимает запросы с настроенного адреса предпросмотра и отклоняет посторонние источники', async () => {
  const original = process.env.CODEX_PREVIEW_HOST
  process.env.CODEX_PREVIEW_HOST = 'personal-preview.example'
  const app = await makeApp(':memory:')
  try {
    const response = await app.inject({ url: '/' })
    expect(response.headers['x-frame-options']).toBeUndefined()
    const signIn = (origin: string) =>
      app.inject({
        method: 'POST',
        url: '/api/auth',
        headers: { host: 'localhost:3000', origin },
        payload: { mode: 'guest' },
      })
    expect((await signIn('https://unrelated.example')).statusCode).toBe(403)
    const preview = await signIn('https://personal-preview.example')
    expect(preview.statusCode).toBe(200)
    expect(preview.cookies[0]).toMatchObject({ httpOnly: true, secure: true })
    expect(preview.headers['set-cookie']).toMatch(/SameSite=None/i)
    expect(preview.headers['set-cookie']).toMatch(/Partitioned/i)
    const local = await signIn('http://localhost:3000')
    expect(local.headers['set-cookie']).toMatch(/SameSite=Strict/i)
    expect(local.headers['set-cookie']).not.toMatch(/Partitioned/i)
    expect(local.statusCode).toBe(200)
  } finally {
    if (original === undefined) delete process.env.CODEX_PREVIEW_HOST
    else process.env.CODEX_PREVIEW_HOST = original
    await app.close()
  }
})

it('сохраняет мир без клиентов и продолжает симуляцию после сна сервера', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'moc-world-'))
  const file = join(dir, 'world.sqlite')
  let now = 900000
  const expected = new Life(now)
  try {
    let app = await makeApp(file, () => now)
    expect((await app.inject({ url: '/healthz' })).json()).toMatchObject({ ok: true, storage: 'sqlite' })
    now += 140000
    await app.close()
    const inspect = async () => {
      const store = new Store(file)
      await store.open()
      try {
        return await store.loadWorld()
      } finally {
        await store.close()
      }
    }
    expected.advance(now)
    expect(expected.report().deliveries).toBeGreaterThan(0)
    expect(await inspect()).toEqual(expected.save())
    now += 2345000
    app = await makeApp(file, () => now)
    await app.close()
    expected.advance(now)
    expect(await inspect()).toEqual(expected.save())
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

it('переносит только подписанный прогресс в пустой мир без перезаписи чужого профиля', async () => {
  let app = await makeApp(':memory:')
  try {
    expect((await app.inject({ url: '/api/backup' })).statusCode).toBe(401)
    const guest = await app.inject({ url: '/api/auth', method: 'POST', payload: { mode: 'guest' } })
    const cookie = guest.cookies[0]!
    const saved = await app.inject({
      url: '/api/backup',
      headers: { cookie: cookie.name + '=' + cookie.value },
    })
    expect(saved.statusCode).toEqual(200)
    expect(saved.body).toMatch(/^MOC1\./)
    await app.close()
    app = await makeApp(':memory:')
    const restore = (file: string) =>
      app.inject({
        url: '/api/auth',
        method: 'POST',
        payload: { mode: 'restore', name: 'Ольха', password: 'restore-test-only', file },
      })
    expect((await restore(saved.body + 'x')).statusCode).toEqual(400)
    const restored = await restore(saved.body)
    expect(restored.statusCode).toEqual(200)
    expect(restored.json().portrait).toEqual(guest.json().portrait)
    expect(restored.json().id).not.toEqual(guest.json().id)
    expect((await restore(saved.body)).statusCode).toEqual(409)
    const url = await app.listen({ port: 0, host: '127.0.0.1' })
    const second = restored.cookies[0]!
    const ws = new WebSocket(url.replace('http', 'ws') + '/api/world', {
      headers: { cookie: second.name + '=' + second.value },
    })
    expect((await waitFor(ws, 'inventory')).pack.stacks.kit?.count).toEqual(4)
    ws.close()
  } finally {
    await app.close()
  }
})

it('два игрока видят один и тот же рюкзак и не могут забрать одну аптечку дважды', async () => {
  const app = await makeApp(':memory:')
  try {
    const url = await app.listen({ port: 0, host: '127.0.0.1' })
    const join = async () => {
      const guest = await app.inject({ url: '/api/auth', method: 'POST', payload: { mode: 'guest' } })
      const session = guest.cookies[0]!
      const ws = new WebSocket(url.replace('http', 'ws') + '/api/world', {
        headers: { cookie: session.name + '=' + session.value },
      })
      await waitFor(ws, 'state')
      return ws
    }
    const a = await join()
    const b = await join()
    a.send(JSON.stringify({ type: 'open', source: 'som' }))
    expect((await waitFor(a, 'error')).message).toContain('ближе')
    a.send(JSON.stringify({ type: 'open', source: 'guide' }))
    expect((await waitFor(a, 'error')).message).toContain('заговори')
    await Promise.all(
      [a, b].map(async (ws) => {
        ws.send(JSON.stringify({ type: 'approach', source: 'som' }))
        const event = await waitFor(ws, 'listing', 6000)
        expect(event.listing?.stock.goods.kit).toBe(1)
      }),
    )
    const observed = waitFor(b, 'listing')
    const mine = waitFor(a, 'inventory')
    const take = JSON.stringify({ type: 'transfer', source: 'som', action: 'take', item: 'kit' })
    a.send(take)
    expect((await observed).listing?.stock.goods.kit).toBeUndefined()
    expect((await mine).pack.stacks.kit?.count).toBe(5)
    b.send(take)
    expect((await waitFor(b, 'error')).message).toContain('уже забрали')
  } finally {
    await app.close()
  }
}, 10000)

it('открывает разговор, даже когда курьер ушёл от костра за время доставки команды', async () => {
  let time = 0
  const app = await makeApp(':memory:', () => time)
  try {
    const url = await app.listen({ port: 0, host: '127.0.0.1' })
    const guest = await app.inject({ url: '/api/auth', method: 'POST', payload: { mode: 'guest' } })
    const session = guest.cookies[0]!
    time = 145000
    const ws = new WebSocket(url.replace('http', 'ws') + '/api/world', {
      headers: { cookie: session.name + '=' + session.value },
    })
    const start = await waitFor(ws, 'state')
    const me = start.actors[0]!
    const courier = start.positions.courier
    expect(Math.hypot(me.x - courier.x, me.y - courier.y)).toBeLessThan(108)
    time = 151000
    const far = (await waitFor(ws, 'state')).positions.courier
    expect(Math.hypot(me.x - far.x, me.y - far.y)).toBeGreaterThan(108)
    ws.send(JSON.stringify({ type: 'approach', source: 'courier' }))
    // Walking from the fire to the truck takes 51 server ticks before the arrival check.
    expect((await waitFor(ws, 'conversation', 6000)).dialogue.npc).toBe('courier')
  } finally {
    await app.close()
  }
}, 10000)
