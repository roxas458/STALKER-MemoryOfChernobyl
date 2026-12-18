import { expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WebSocket } from 'ws'
import type { Event } from '../../packages/network/src/index.ts'
import { makeApp } from '../../apps/server/src/app.ts'

function waitFor<T extends Event['type']>(socket: WebSocket, type: T) {
  return new Promise<Extract<Event, {type:T}>>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Нет события ' + type)), 2500)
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
  const file = join(dir,'test.sqlite')
  let app = await makeApp(file)
  let url = await app.listen({port:0,host:'127.0.0.1'})
  const auth = (name:string, password = 'example-test-password', mode = 'register') =>
    app.inject({method:'POST',url:'/api/auth', payload:{mode,name,password,...mode==='register'?{portrait:1}:{}}})
  const connect = (cookie:string) => new WebSocket(url.replace('http','ws') + '/api/world',{headers:{cookie}})
  try {
    const a = await auth('Сокол')
    const one = a.cookies[0]!
    const cookie = one.name + '=' + one.value
    expect(one.httpOnly).toBe(true)
    expect((await auth('сокол')).statusCode).toBe(409)
    expect((await auth('Сокол','invalid-password','login')).statusCode).toBe(401)
    const denied = connect('')
    expect(await new Promise(resolve => denied.on('close', resolve))).toBe(4001)
    const player = connect(cookie)
    await waitFor(player,'hello')
    const two = (await auth('Ворон')).cookies[0]!
    const other = connect(two.name + '=' + two.value)
    const peers = await waitFor(other,'state')
    expect(peers.actors.map(p => p.name)).toEqual(['Сокол','Ворон'])
    const send = (payload:object) => player.send(JSON.stringify(payload))
    send({type:'talk',npc:'operator'})
    expect((await waitFor(player,'error')).message).toContain('ближе')
    send({type:'talk',npc:'guide',answer:'deliver'})
    expect((await waitFor(player,'error')).message).toContain('недоступен')
    send({type:'talk',npc:'guide'})
    await waitFor(player,'conversation')
    send({type:'talk',npc:'guide',answer:'accept'})
    expect((await waitFor(player,'conversation')).stage).toBe('transmitter')
    send({type:'say',text:'Приём!'})
    expect((await waitFor(other,'chat')).line).toMatchObject({text:'Приём!',author:'Сокол'})
    send({type:'steer',x:999,y:0})
    await waitFor(player,'error')
    send({type:'steer',x:1,y:0})
    await waitFor(other,'state')
    const snapshot = await waitFor(other,'state')
    expect(snapshot.actors[0]!.x).toBeGreaterThan(peers.actors[0]!.x)
    expect(snapshot.actors[1]!.x).toEqual(peers.actors[1]!.x)
    await app.close()
    app = await makeApp(file)
    url = await app.listen({port:0,host:'127.0.0.1'})
    const restored = connect(cookie)
    const state = await waitFor(restored,'state')
    expect(state.stage).toBe('transmitter')
    expect(state.actors[0]!.x).toBeGreaterThanOrEqual(snapshot.actors[0]!.x)
    const logout = app.inject({ method:'POST',url:'/api/logout',headers:{cookie} })
    expect(await new Promise(resolve => restored.on('close', resolve))).toBe(4001)
    expect((await logout).statusCode).toBe(204)
    expect((await app.inject({url:'/api/session',headers:{cookie}})).json().player).toBeNull()
  } finally {
    await app.close()
    rmSync(dir, {recursive:true,force:true})
  }
}, 15000)
