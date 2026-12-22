import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import Fastify, { type FastifyRequest } from 'fastify'
import cookie from '@fastify/cookie'
import rateLimit from '@fastify/rate-limit'
import serve from '@fastify/static'
import websocket from '@fastify/websocket'
import { authorization } from '@moc/network'
import { maxPlayers } from '@moc/shared'
import { profile, sessionSeconds, Store } from './store.ts'
import { Life } from '@moc/alife'
import { archive, recover, backupKey } from './backup.ts'
import { Room } from './room.ts'

const key = 'moc_session'
const root = fileURLToPath(new URL('../../client/dist/', import.meta.url))

export async function makeApp(path: string, clock: () => number = Date.now) {
  const app = Fastify({
    bodyLimit: 2048,
    trustProxy: process.env.RENDER === 'true' ? (_address: string, hop: number) => hop === 0 : false,
  })
  const previewOrigin = process.env.CODEX_PREVIEW_HOST
    ? 'https://' + process.env.CODEX_PREVIEW_HOST
    : undefined
  function cookieOptions(req: FastifyRequest) {
    // The authenticated Cloud preview can run inside a cross-site frame.
    // Scope that cookie to its top-level site. Direct play keeps strict cookies.
    const embedded = !!previewOrigin && req.headers.origin === previewOrigin
    return {
      path: '/',
      httpOnly: true,
      sameSite: embedded ? ('none' as const) : ('strict' as const),
      partitioned: embedded,
      secure: req.protocol === 'https' || req.headers.origin?.startsWith('https://') === true,
    }
  }
  const store = new Store(path)
  await store.open()
  const signingKey = backupKey(path)
  const life = new Life(clock(), await store.loadWorld())
  await store.saveWorld(life.save())
  const room = new Room(store, life, clock)
  await app.register(cookie)
  await app.register(rateLimit, { global: false })
  await app.register(websocket, { options: { maxPayload: 2048, perMessageDeflate: false } })

  app.addHook('onRequest', async (req, res) => {
    res.header('X-Content-Type-Options', 'nosniff')
    if (!previewOrigin) res.header('X-Frame-Options', 'DENY')
    if (req.url === '/' || req.url.startsWith('/index.html')) res.header('Cache-Control', 'no-store')
    if (!req.url.startsWith('/api/')) return
    res.header('Cache-Control', 'no-store')
    const origin = req.headers.origin
    if (
      origin &&
      origin !== previewOrigin &&
      origin !== process.env.RENDER_EXTERNAL_URL &&
      origin !== 'https://' + req.host &&
      origin !== 'http://' + req.host
    )
      return res.code(403).send({ message: 'Источник не разрешён' })
  })

  app.get('/healthz', async (_req, res) => {
    res.header('Cache-Control', 'no-store')
    await store.ping()
    return { ok: true, version: '0.2.0', storage: /^postgres(ql)?:/.test(path) ? 'postgres' : 'sqlite' }
  })
  app.get('/api/session', async (req) => {
    const save = await store.lookup(req.cookies[key])
    return { player: save ? profile(save) : null, online: room.size, capacity: maxPlayers }
  })
  app.get('/api/backup', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, res) => {
    const save = await store.lookup(req.cookies[key])
    if (!save) return res.code(401).send({ message: 'Войди в игру.' })
    if (!signingKey) return res.code(503).send({ message: 'Не задан ключ сохранений.' })
    res.header('Content-Type', 'application/octet-stream')
    res.header('Content-Disposition', 'attachment; filename="STALKER-MoC-' + Date.now() + '.moc"')
    return archive(room.snapshot(save.id) ?? save, signingKey)
  })
  app.post(
    '/api/auth',
    { bodyLimit: 270000, config: { rateLimit: { max: 12, timeWindow: '1 minute' } } },
    async (req, res) => {
      const parsed = authorization.safeParse(req.body)
      if (!parsed.success)
        return res.code(400).send({ message: 'Позывной от 3 до 18 символов, пароль от 8 до 96.' })
      const restored =
        parsed.data.mode === 'restore' && signingKey ? recover(parsed.data.file, signingKey) : undefined
      if (parsed.data.mode === 'restore' && !restored)
        return res.code(400).send({ message: 'Файл повреждён или сохранён на другом сервере.' })
      const result = await store.authorize(parsed.data, room.size, restored)
      if (!result) {
        if (parsed.data.mode === 'login')
          return res.code(401).send({ message: 'Неверный позывной или пароль' })
        return res.code(409).send({ message: 'Этот позывной уже занят' })
      }
      const old = req.cookies[key]
      if (old) {
        await room.disconnect(old)
        await store.logout(old)
      }
      res.setCookie(key, result.token, { ...cookieOptions(req), maxAge: sessionSeconds })
      return result.player
    },
  )

  app.post('/api/logout', async (req, res) => {
    const token = req.cookies[key]
    if (token) {
      await room.disconnect(token)
      await store.logout(token)
    }
    return res.clearCookie(key, cookieOptions(req)).code(204).send()
  })
  app.get('/api/world', { websocket: true }, (socket, req) => {
    void room.join(socket, req.cookies[key]).catch(() => socket.close(1011, 'Storage unavailable'))
  })
  if (existsSync(root)) await app.register(serve, { root })
  app.addHook('preClose', async () => room.stop())
  app.addHook('onClose', async () => store.close())
  return app
}
