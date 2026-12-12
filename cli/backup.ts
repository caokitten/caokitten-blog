import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  statSync,
  unlinkSync,
  renameSync,
} from 'node:fs'
import { resolve, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { zipSync, unzipSync, strToU8 } from 'fflate'
import { stringify } from 'yaml'
import { db, dir, tx, list, get, settings, log } from '../src/server/db.ts'
import { assetPath, digest, type Article } from '../src/server/content.ts'
const folder = resolve(process.env.BACKUP_DIR || 'backups')
mkdirSync(folder, { recursive: true })
export function backups() {
  return readdirSync(folder)
    .filter((n) => /^blog-[\w-]+\.zip$/.test(n))
    .sort()
    .reverse()
}
export function archivePath(name = backups()[0]) {
  if (!name || !backups().includes(name)) throw Error('找不到备份')
  return join(folder, name)
}
export function backup() {
  const id =
    'blog-' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID().slice(0, 8)
  const temp = join(folder, id + '.sqlite')
  db.prepare('VACUUM INTO ?').run(temp)
  const snap = new DatabaseSync(temp, { readOnly: true })
  const files: Record<string, Uint8Array> = { 'blog.db': readFileSync(temp) }
  try {
    for (const row of snap.prepare('SELECT value FROM assets').all()) {
      const asset = JSON.parse(String(row.value))
      files[asset.path] = readFileSync(join(dir, asset.path))
    }
    const name = id + '.zip'
    writeFileSync(join(folder, name + '.tmp'), zipSync(files, { level: 1 }), { mode: 0o600 })
    renameSync(join(folder, name + '.tmp'), join(folder, name))
    return name
  } finally {
    snap.close()
    unlinkSync(temp)
  }
}
export function prune() {
  for (const n of backups().slice(1)) {
    const file = archivePath(n)
    if (Date.now() - statSync(file).mtimeMs > 14 * 86400000) unlinkSync(file)
  }
}
export function restore(name: string) {
  const files = unzipSync(readFileSync(archivePath(name)))
  const temp = join(folder, randomUUID() + '.sqlite')
  if (!files['blog.db']) throw Error('无效备份')
  const safety = backup()
  writeFileSync(temp, files['blog.db'], { mode: 0o600 })
  db.prepare('ATTACH DATABASE ? AS snap').run(temp)
  try {
    if (
      db.prepare('PRAGMA snap.integrity_check').get()?.integrity_check !== 'ok' ||
      db.prepare('PRAGMA snap.user_version').get()?.user_version !== 1
    )
      throw Error('数据库版本或完整性错误')
    const tables = [
      'settings',
      'assets',
      'pages',
      'friends',
      'projects',
      'quotes',
      'xiaoyu_profile',
      'xiaoyu_diaries',
      'xiaoyu_status',
      'xiaoyu_animations',
      'posts',
      'categories',
      'tags',
      'post_tags',
      'post_revisions',
      'operation_logs',
    ]
    tx(() => {
      for (const r of db.prepare('SELECT value FROM snap.assets').all()) {
        const a = JSON.parse(String(r.value)),
          buf = files[a.path]
        if (
          !/^uploads\/[a-z]+\/[a-f0-9]{64}\.\w+$/.test(a.path) ||
          !buf ||
          digest(Buffer.from(buf)) !== a.id
        )
          throw Error('备份图片校验失败')
        const path = join(dir, a.path)
        mkdirSync(resolve(path, '..'), { recursive: true })
        writeFileSync(path, buf)
      }
      for (const t of [...tables].reverse()) db.exec('DELETE FROM main.' + t)
      for (const t of tables) db.exec('INSERT INTO main.' + t + ' SELECT * FROM snap.' + t)
      log('restore')
    })
    return { restored: name, safety }
  } finally {
    db.exec('DETACH DATABASE snap')
    unlinkSync(temp)
  }
}
export function pack(p: Article) {
  const files: Record<string, Uint8Array> = {}
  const src =
    '---\n' +
    stringify({ ...p.data, version: p.version, slug: p.id, deleted: p.deleted }) +
    '---\n' +
    p.body
  const md = src.replace(/\/media\/([a-f0-9]{64})/g, (url, id) => {
    const asset = get('assets', id)
    if (!asset) return url
    const file = 'images/' + id + '.' + asset.format
    files[file] = readFileSync(assetPath(id))
    return './' + file
  })
  files['index.md'] = strToU8(md)
  return files
}
export function exportData() {
  const files: Record<string, Uint8Array> = {
    'site.yaml': strToU8(stringify(settings())),
    'about/README.md': strToU8(get<string>('pages', 'about') || ''),
  }
  for (const p of list<Article>('posts'))
    for (const [file, bytes] of Object.entries(pack(p))) files['posts/' + p.id + '/' + file] = bytes
  for (const a of list('assets')) files['media/' + a.id] = readFileSync(assetPath(a.id))
  for (const name of [
    'friends',
    'projects',
    'quotes',
    'xiaoyu_profile',
    'xiaoyu_diaries',
    'xiaoyu_status',
    'xiaoyu_animations',
    'assets',
  ] as const)
    files[name + '.json'] = strToU8(JSON.stringify(list(name), null, 2))
  return zipSync(files)
}
