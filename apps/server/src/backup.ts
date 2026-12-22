import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Character } from './store.ts'

// Render generates a service secret once. Only local SQLite installations keep a key beside the database.
const memoryKey = randomBytes(32)
export function backupKey(source: string) {
  const secret = process.env.MOC_SAVE_SECRET
  if (secret) return Buffer.from(secret)
  if (source === ':memory:') return memoryKey
  if (/^postgres/.test(source)) return undefined
  const path = join(dirname(source), 'moc-save.key')
  if (!existsSync(path)) writeFileSync(path, randomBytes(32), { flag: 'wx', mode: 0o600 })
  return readFileSync(path)
}
function sign(content: string, key: Buffer) {
  return createHmac('sha256', key).update(content).digest()
}
export function archive(character: Character, key: Buffer) {
  // Character contains gameplay only. Never serialize the peer, account row or session.
  const content = 'MOC1.' + Buffer.from(JSON.stringify(character)).toString('base64url')
  return content + '.' + sign(content, key).toString('hex')
}
export function recover(file: string, key: Buffer): Character | undefined {
  const match = /^(MOC1\.([A-Za-z0-9_-]+))\.([a-f0-9]{64})$/.exec(file.trim())
  if (!match || !timingSafeEqual(sign(match[1]!, key), Buffer.from(match[3]!, 'hex'))) return
  const saved: Character = JSON.parse(Buffer.from(match[2]!, 'base64url').toString('utf8'))
  if (saved.pack.version === 1) return saved
}
