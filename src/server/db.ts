import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import { resolve } from 'node:path'
import { sqliteTable, text, QueryBuilder } from 'drizzle-orm/sqlite-core'
import { eq } from 'drizzle-orm'
import { site } from '../config.ts'
export const dir = resolve(process.env.DATA_DIR || 'data')
mkdirSync(dir, { recursive: true })
export const db = new DatabaseSync(resolve(dir, 'blog.db'))
db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;')
export function tx<T>(fn: () => T) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
const migrations = readMigrationFiles({ migrationsFolder: 'migrations' })
const version = () => Number(db.prepare('PRAGMA user_version').get()?.user_version)
if (version() > migrations.length) throw Error('数据库版本比当前应用新')
if (version() < migrations.length)
  tx(() => {
    for (let i = version(); i < migrations.length; i++) {
      for (const statement of migrations[i].sql) db.exec(statement)
      db.exec('PRAGMA user_version=' + (i + 1))
    }
  })
type Bucket =
  | 'settings'
  | 'posts'
  | 'assets'
  | 'pages'
  | 'friends'
  | 'projects'
  | 'quotes'
  | 'xiaoyu_profile'
  | 'xiaoyu_diaries'
  | 'xiaoyu_status'
  | 'xiaoyu_animations'
const builder = new QueryBuilder()
const model = (name: Bucket) =>
  sqliteTable(name, { id: text('id').primaryKey(), value: text('value').notNull() })
export function get<T = any>(name: Bucket, id = 'main'): T | undefined {
  const table = model(name)
  const q = builder.select().from(table).where(eq(table.id, id)).toSQL()
  const row = db.prepare(q.sql).get(...(q.params as string[]))
  return row ? JSON.parse(String(row.value)) : undefined
}
export function list<T = any>(name: Bucket): T[] {
  const q = builder.select().from(model(name)).toSQL()
  return db
    .prepare(q.sql)
    .all()
    .map((r) => JSON.parse(String(r.value)))
}
export function set(name: Bucket, id: string, value: unknown) {
  db.prepare(
    'INSERT INTO ' + name + ' VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value',
  ).run(id, JSON.stringify(value))
}
export function remove(name: Bucket, id: string) {
  return db.prepare('DELETE FROM ' + name + ' WHERE id=?').run(id).changes
}
export function log(action: string) {
  db.prepare('INSERT INTO operation_logs(action) VALUES(?)').run(action)
}
export const defaults = {
  ...site,
  greeting: "Hi, I'm caokitten!",
  day: '/ali-day.webp',
  night: '/ali-night.webp',
  primary: '',
  logo: '/cat.svg',
  pet: true,
  phrases: {
    welcome: '你好呀，要来我的小窝看看吗？',
    morning: '早上好，今天也要加油哦！',
    night: '已经这么晚了呀……',
    hover: '嗯？在找我吗？',
    sleep: '呼……有点困了。',
    diary: '我又写了一篇日记哦！',
  },
}
export const settings = () => ({ ...defaults, ...get<Partial<typeof defaults>>('settings') })
export type Diary = {
  id: string
  externalId: string
  title: string
  content: string
  assets: string[]
  mood?: string
  weather?: string
  publishedAt: string
  source: 'cli' | 'cortico'
  hidden?: boolean
  deleted?: boolean
  hash?: string
}
export function diaries() {
  return list<Diary>('xiaoyu_diaries')
    .filter((d) => !d.deleted && !d.hidden)
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .map(({ hash, externalId, ...d }) => d)
}
export function status() {
  const s = get('xiaoyu_status')
  return {
    ...(s && Date.now() - Date.parse(s.updatedAt) < 600000
      ? s
      : { state: 'idle', text: '', updatedAt: null }),
    latest: diaries()[0]?.id || null,
  }
}
export function profile() {
  return get('xiaoyu_profile') || { name: '小鱼', english: 'Xiaoyu' }
}
