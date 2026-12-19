import { makeApp } from './app.ts'

const app = await makeApp(process.env.MOC_DB || '.local/crossing.sqlite')
const address = await app.listen({
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '127.0.0.1',
})
console.log('STALKER-MoC · Переправа · ' + address)
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    void app.close()
  })
