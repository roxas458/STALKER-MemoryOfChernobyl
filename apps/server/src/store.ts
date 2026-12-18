import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'
import type { Authorization } from '@moc/network'
import type { Profile, Save } from '@moc/shared'
import { spawns } from '@moc/world'

const derive = promisify(scrypt)
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
export const sessionSeconds = 7 * 86400
export const profile = ({ id, name, portrait }: Save): Profile => ({ id, name, portrait })

export class Store {
  private db: DatabaseSync

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
    this.db = new DatabaseSync(path)
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, canonical TEXT UNIQUE NOT NULL,
        portrait INTEGER NOT NULL, salt TEXT, hash BLOB,
        x REAL NOT NULL, y REAL NOT NULL, stage TEXT NOT NULL DEFAULT 'arrival',
        visits INTEGER NOT NULL DEFAULT 0
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players(id),
        expires INTEGER NOT NULL
      ) STRICT;`)
    this.prune()
  }

  prune() {
    this.db.prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now())
    this.db.exec('DELETE FROM players WHERE hash IS NULL AND id NOT IN (SELECT player FROM sessions)')
  }

  lookup(token?: string) {
    if (!token) return
    return this.db.prepare(`SELECT id, name, portrait, x, y, stage, visits FROM players
      JOIN sessions ON players.id = sessions.player WHERE token = ? AND expires > ?`)
      .get(digest(token), Date.now()) as Save | undefined
  }

  async authorize(data: Authorization, count: number) {
    let id = randomUUID().toString()
    if (data.mode === 'login') {
      const row = this.db.prepare('SELECT id, salt, hash FROM players WHERE canonical = ?')
        .get(data.name.toLowerCase()) as { id: string; salt: string; hash: Uint8Array } | undefined
      const hash = await derive(data.password, row?.salt ?? 'absent-profile', 64) as Buffer
      if (!row?.hash || !timingSafeEqual(hash, row.hash)) return
      id = row.id
    } else {
      const guest = data.mode === 'guest'
      const name = guest ? 'Гость-' + randomBytes(4).toString('hex') : data.name
      const salt = randomBytes(16).toString('hex')
      const hash = guest ? null : await derive(data.password, salt, 64) as Buffer
      const spawn = spawns[count % spawns.length]!
      const insert = this.db.prepare(`INSERT INTO players (id, name, canonical, portrait, salt, hash, x, y)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(canonical) DO NOTHING`)
      if (!insert.run(id, name, name.toLowerCase(), guest ? 5 : data.portrait, salt, hash, spawn.x, spawn.y).changes) return
    }
    const token = randomBytes(32).toString('base64url')
    this.db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(digest(token), id, Date.now()+sessionSeconds*1000)
    return { token, player: profile(this.lookup(token)!) }
  }

  logout(token: string) {
    this.db.prepare('DELETE FROM sessions WHERE token = ?').run(digest(token))
  }

  persist(save: Save) {
    this.db.prepare('UPDATE players SET x = ?, y = ?, stage = ?, visits = ? WHERE id = ?')
      .run(save.x, save.y, save.stage, save.visits, save.id)
  }

  close() { this.db.close() }
}
