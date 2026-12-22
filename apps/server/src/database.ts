import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import pg from 'pg'

type Value = string | number | Buffer | null
// Keep one ordered connection per game room. Fire-and-forget checkpoints must
// never overtake a later save for the same character.
export class Database {
  private sqlite?: DatabaseSync
  private pool?: pg.Pool
  constructor(source: string) {
    if (/^postgres(ql)?:\/\//.test(source)) {
      this.pool = new pg.Pool({
        connectionString: source,
        max: 1,
        connectionTimeoutMillis: 5000,
        statement_timeout: 8000,
      })
      this.pool.on('error', () => console.error('Потеряно соединение с базой данных'))
    } else {
      if (source !== ':memory:') mkdirSync(dirname(source), { recursive: true })
      this.sqlite = new DatabaseSync(source)
    }
  }

  async setup() {
    const schema = `
      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, canonical TEXT UNIQUE NOT NULL,
        portrait INTEGER NOT NULL, salt TEXT, hash ${this.pool ? 'BYTEA' : 'BLOB'},
        x DOUBLE PRECISION NOT NULL, y DOUBLE PRECISION NOT NULL, stage TEXT NOT NULL DEFAULT 'arrival',
        visits INTEGER NOT NULL DEFAULT 0, details TEXT
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players(id),
        expires BIGINT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS crossing_world (
        id INTEGER PRIMARY KEY, saved BIGINT NOT NULL, details TEXT NOT NULL
      );`
    if (this.pool) await this.pool.query(schema)
    else {
      const db = this.sqlite!
      db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')
      db.exec(schema)
      if (
        !db
          .prepare('PRAGMA table_info(players)')
          .all()
          .some((column) => column.name === 'details')
      )
        db.exec('ALTER TABLE players ADD COLUMN details TEXT')
    }
  }
  private sql(statement: string) {
    let n = 0
    return statement.replace(/\?/g, () => '$' + ++n)
  }
  async one<T>(sql: string, ...args: Value[]): Promise<T | undefined> {
    return (
      this.pool
        ? (await this.pool.query(this.sql(sql), args)).rows[0]
        : this.sqlite!.prepare(sql).get(...args)
    ) as T | undefined
  }
  async run(sql: string, ...args: Value[]) {
    return this.pool
      ? (await this.pool.query(this.sql(sql), args)).rowCount
      : Number(this.sqlite!.prepare(sql).run(...args).changes)
  }
  async close() {
    if (this.pool) await this.pool.end()
    else this.sqlite!.close()
  }
}
