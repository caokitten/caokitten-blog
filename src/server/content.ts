import { styleSchema } from './writing.ts'
import { z } from 'zod'
import { parse } from 'yaml'
import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { db, dir, get, set, tx, log, type Diary } from './db.ts'
export const digest = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')
export const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
export const label = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^\\/?#%]+$/)
  .refine((s) => s !== '.' && s !== '..')
export const meta = z.object({
  style: styleSchema.optional(),
  title: z.string().trim().min(1).max(300),
  description: z.string().default(''),
  published: z.coerce.date(),
  image: z.string().optional(),
  category: label.default('随笔'),
  tags: z.array(label).default([]),
  draft: z.boolean().default(false),
  pinned: z.boolean().default(false),
})
export type Article = {
  id: string
  body: string
  data: Omit<z.infer<typeof meta>, 'published'> & { published: string }
  version: number
  deleted?: boolean
}
export function parseMd(src: string) {
  const match = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(src)
  if (!match) throw Error('缺少 Markdown 元数据')
  return { data: parse(match[1]), body: src.slice(match[0].length) }
}
export function assetPath(id: string) {
  const a = get('assets', id)
  if (!a) throw Error('资源不存在')
  return join(dir, a.path)
}
export async function storeImage(bytes: Buffer, group: string) {
  if (bytes.length > 10 * 1024 * 1024) throw Error('图片过大')
  const info = await sharp(bytes, { limitInputPixels: 24000000 }).metadata()
  if (
    !['jpeg', 'png', 'webp', 'gif'].includes(info.format) ||
    !info.width ||
    !info.height ||
    info.width * info.height * (info.pages || 1) > 60000000
  )
    throw Error('图片格式或尺寸错误')
  const id = digest(bytes)
  const path = 'uploads/' + group + '/' + id + '.' + info.format
  mkdirSync(join(dir, 'uploads', group), { recursive: true })
  if (!get('assets', id) || !existsSync(assetPath(id))) {
    writeFileSync(join(dir, path), bytes)
    set('assets', id, {
      id,
      path,
      format: info.format,
      fish: group === 'xiaoyu',
      url: '/media/' + id,
    })
  }
  if (group === 'xiaoyu')
    set('assets', id, { ...get<Record<string, unknown>>('assets', id), fish: true })
  return get('assets', id)
}
export function saveArticle(article: Article, expected?: number) {
  const id = slug.parse(article.id)
  const old = get<Article>('posts', id)
  if ((old?.version ?? 0) !== (expected ?? 0)) throw Error('版本冲突，请先 pull 并合并')
  const d = meta.parse(article.data)
  const value = {
    ...article,
    data: { ...d, published: d.published.toISOString(), tags: [...new Set(d.tags)] },
    version: (old?.version || 0) + 1,
  }
  set('posts', id, value)
  db.prepare('INSERT INTO post_revisions(id,version,value) VALUES(?,?,?)').run(
    id,
    value.version,
    JSON.stringify(value),
  )
  db.prepare('INSERT OR IGNORE INTO categories VALUES(?)').run(d.category)
  db.prepare('DELETE FROM post_tags WHERE post=?').run(id)
  for (const tag of value.data.tags) {
    db.prepare('INSERT OR IGNORE INTO tags VALUES(?)').run(tag)
    db.prepare('INSERT INTO post_tags VALUES(?,?)').run(id, tag)
  }
  return { id, version: value.version, url: '/posts/' + id + '/' }
}
export const publicText = z
  .string()
  .trim()
  .min(1)
  .max(60000)
  .refine((v) => !/<\/?[a-z!][^>]*>|javascript\s*:|data\s*:\s*text\/html/i.test(v))
const short = publicText.pipe(z.string().max(160))
const asset = z
  .string()
  .regex(/^[a-f0-9]{64}$/)
  .refine((id) => get('assets', id)?.fish === true)
export const fishProfile = z
  .object({
    name: short,
    english: short,
    avatar: asset,
    portrait: asset,
    bio: publicText,
    birthday: short,
    personality: short,
    likes: short,
    mood: short,
  })
  .partial()
  .strict()
export const fishStatus = z
  .object({
    state: z.enum(['idle', 'happy', 'sleeping', 'reading', 'writing', 'thinking']),
    text: short.optional(),
    mood: short.optional(),
    updatedAt: z.string().datetime({ offset: true }).optional(),
  })
  .strict()
export const diarySchema = z
  .object({
    externalId: z.string().regex(/^[a-zA-Z0-9_.:-]{1,128}$/),
    title: short,
    content: publicText,
    mood: short.optional(),
    weather: short.optional(),
    publishedAt: z.string().datetime({ offset: true }),
    assets: z.array(asset).max(12).default([]),
  })
  .strict()
export function receive(kind: string, input: unknown, source: 'cli' | 'cortico') {
  return tx(() => {
    log(source + ' ' + kind)
    if (kind === 'profile') {
      const value = { ...get('xiaoyu_profile'), ...fishProfile.parse(input) }
      set('xiaoyu_profile', 'main', value)
      return value
    }
    if (kind === 'status') {
      const data = fishStatus.parse(input)
      const now = new Date().toISOString()
      if (data.updatedAt && Date.parse(data.updatedAt) > Date.now() + 60000) throw Error('时间无效')
      const value = { ...data, updatedAt: data.updatedAt || now }
      set('xiaoyu_status', 'main', value)
      return value
    }
    const data = diarySchema.parse(input)
    if (source === 'cortico' && /!\[|^\s*\[.*\]:/m.test(data.content))
      throw Error('请使用 assets 上传日记图片')
    const hash = digest(JSON.stringify(data))
    const old = db
      .prepare("SELECT value FROM xiaoyu_diaries WHERE json_extract(value,'$.externalId')=?")
      .get(data.externalId)
    if (old) {
      const d: Diary = JSON.parse(String(old.value))
      if (d.hash !== hash) throw Error('conflict')
      return { id: d.id, duplicate: true }
    }
    const id = randomUUID()
    set('xiaoyu_diaries', id, { ...data, id, source, hash })
    return { id, duplicate: false }
  })
}
