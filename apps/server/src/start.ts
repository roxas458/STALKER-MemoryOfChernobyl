import { makeApp } from './app.ts'

if (process.env.RENDER === 'true' && !process.env.MOC_SAVE_SECRET)
  throw new Error('Для публикации требуется MOC_SAVE_SECRET')
const app = await makeApp(process.env.DATABASE_URL || process.env.MOC_DB || '.local/crossing.sqlite')
const address = await app.listen({
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? (process.env.RENDER === 'true' ? '0.0.0.0' : '127.0.0.1'),
})
console.log('STALKER-MoC · Переправа · ' + address)
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    void app.close()
  })
