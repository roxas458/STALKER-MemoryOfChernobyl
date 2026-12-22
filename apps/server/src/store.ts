import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type { Authorization } from '@moc/network'
import type { LifeSave } from '@moc/alife'
import type { NpcId, Profile, Save } from '@moc/shared'
import { starter, type Pack } from '@moc/inventory'
import type { Line } from '@moc/dialogues'
import { regular, startPoint, loadout, type Origin } from '@moc/characters'
import { Database } from './database.ts'

export type Character = Save & { origin: Origin; pack: Pack; logs: Partial<Record<NpcId, Line[]>> }
const derive = promisify(scrypt)
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
export const sessionSeconds = 7 * 86400
export const profile = ({ id, name, portrait, side }: Save): Profile => ({ id, name, portrait, side })

export class Store {
  private db: Database
  constructor(source: string) {
    this.db = new Database(source)
  }

  async open() {
    await this.db.setup()
    await this.prune()
  }
  async prune() {
    await this.db.run('DELETE FROM sessions WHERE expires <= ?', Date.now())
    await this.db.run('DELETE FROM players WHERE hash IS NULL AND id NOT IN (SELECT player FROM sessions)')
  }
  async ping() {
    await this.db.one('SELECT 1')
  }
  async loadWorld(): Promise<LifeSave | undefined> {
    const row = await this.db.one<{ details: string }>('SELECT details FROM crossing_world WHERE id = 1')
    return row ? JSON.parse(row.details) : undefined
  }
  saveWorld(save: LifeSave) {
    return this.db.run(
      `INSERT INTO crossing_world (id,saved,details) VALUES (1,?,?)
     ON CONFLICT(id) DO UPDATE SET saved=excluded.saved, details=excluded.details
     WHERE crossing_world.saved <= excluded.saved`,
      save.wallMs,
      JSON.stringify(save),
    )
  }
  async lookup(token?: string): Promise<Character | undefined> {
    if (!token) return
    const row = await this.db.one<Save & { details: string | null }>(
      `SELECT id, name, portrait, x, y, stage, visits, details FROM players
      JOIN sessions ON players.id = sessions.player WHERE token = ? AND expires > ?`,
      digest(token),
      Date.now(),
    )
    if (!row) return
    const { details, ...base } = row
    const extra = details ? JSON.parse(details) : { pack: starter(), logs: {} }
    const origin: Origin = extra.origin ?? regular()
    return {
      ...base,
      origin,
      side: base.stage === 'crew' ? 'sky' : origin.faction,
      pack: extra.pack,
      logs: extra.logs,
    }
  }
  async authorize(data: Authorization, count: number, restored?: Character) {
    if (data.mode === 'restore' && !restored) return
    let id: string = randomUUID()
    if (data.mode === 'login') {
      const row = await this.db.one<{ id: string; salt: string; hash: Uint8Array }>(
        'SELECT id, salt, hash FROM players WHERE canonical = ?',
        data.name.toLowerCase(),
      )
      const hash = (await derive(data.password, row?.salt ?? 'absent-profile', 64)) as Buffer
      if (!row?.hash || !timingSafeEqual(hash, row.hash)) return
      id = row.id
    } else {
      const guest = data.mode === 'guest'
      const name = guest ? 'Гость-' + randomBytes(4).toString('hex') : data.name
      const salt = randomBytes(16).toString('hex')
      const hash = guest ? null : ((await derive(data.password, salt, 64)) as Buffer)
      const origin = restored?.origin ?? (data.mode === 'register' ? data.origin : undefined) ?? regular()
      const spawn = restored ?? startPoint(origin, count)
      if (
        !(await this.db.run(
          `INSERT INTO players (id, name, canonical, portrait, salt, hash, x, y,stage,visits,details)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?,?,?,?) ON CONFLICT(canonical) DO NOTHING`,
          id,
          name,
          name.toLowerCase(),
          data.mode === 'register' ? data.portrait : (restored?.portrait ?? 5),
          salt,
          hash,
          spawn.x,
          spawn.y,
          restored?.stage ?? 'arrival',
          restored?.visits ?? 0,
          JSON.stringify({ origin, pack: restored?.pack ?? loadout(origin), logs: restored?.logs ?? {} }),
        ))
      )
        return
    }
    const token = randomBytes(32).toString('base64url')
    await this.db.run(
      'INSERT INTO sessions VALUES (?, ?, ?)',
      digest(token),
      id,
      Date.now() + sessionSeconds * 1000,
    )
    return { token, player: profile((await this.lookup(token))!) }
  }
  logout(token: string) {
    return this.db.run('DELETE FROM sessions WHERE token = ?', digest(token))
  }
  persist(save: Character) {
    return this.db.run(
      'UPDATE players SET x = ?, y = ?, stage = ?, visits = ?, details = ? WHERE id = ?',
      save.x,
      save.y,
      save.stage,
      save.visits,
      JSON.stringify({ origin: save.origin, pack: save.pack, logs: save.logs }),
      save.id,
    )
  }
  close() {
    return this.db.close()
  }
}
