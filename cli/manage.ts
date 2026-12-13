import { mapImages } from '../src/server/writing.ts'
import { readFileSync } from 'node:fs'
import { zipSync } from 'fflate'
import { z } from 'zod'
import {
  db,
  tx,
  get,
  set,
  list,
  remove,
  log,
  settings,
  profile,
  type Diary,
} from '../src/server/db.ts'
import {
  slug,
  saveArticle,
  receive,
  storeImage,
  type Article,
  label,
} from '../src/server/content.ts'
import { loadProjects } from '../scripts/sync-projects.mjs'
import { backup, backups, archivePath, restore, exportData, pack } from './backup.ts'
export interface RequestData {
  cmd: string
  args: string[]
  yes?: boolean
  version?: number
  data?: any
  body?: string
  images?: Record<string, string>
  image?: string
}
const web = z
  .string()
  .url()
  .regex(/^https?:\/\//)
const resource = z.union([web, z.string().regex(/^\/[\w./-]+$/)])
const author = z.object({
  author: label,
  signature: z.string(),
  avatar: resource,
  github: web,
  bilibili: web.or(z.literal('')),
  email: z.string().email().or(z.literal('')),
  qq: z.string(),
  wechat: z.string(),
})
const config = author.extend({
  title: z.string().min(1),
  greeting: z.string(),
  intro: z.string(),
  note: z.string(),
  logo: resource,
  day: resource,
  night: resource,
  theme: z.enum(['system', 'dark', 'light']),
  primary: z.string().regex(/^(#[0-9a-fA-F]{6})?$/),
  pageSize: z.number().int().min(1).max(100),
  categories: z.array(label),
  nav: z.array(z.tuple([z.string().regex(/^[\w/-]*$/), label])),
  pet: z.boolean(),
  phrases: z.record(z.string().max(120)),
})
const binary = (data: Uint8Array) => ({ zip: Buffer.from(data).toString('base64') })
function required<T>(value: T | undefined): T {
  if (!value) throw Error('记录不存在')
  return value
}
export async function manage(r: RequestData): Promise<any> {
  const {
    cmd,
    args: [id, arg, extra, fourth],
  } = r
  const image = async (group: string) => storeImage(Buffer.from(required(r.image), 'base64'), group)
  log('ck ' + cmd.slice(0, 50))
  switch (cmd) {
    case 'connect':
    case 'doctor':
    case 'status':
      return {
        title: settings().title,
        sqlite: db.prepare('PRAGMA quick_check').get(),
        posts: list('posts').filter((p) => !p.deleted && !p.data.draft).length,
        drafts: list('posts').filter((p) => p.data.draft && !p.deleted).length,
        diaries: list('xiaoyu_diaries').length,
        friends: list('friends').length,
      }
    case 'backup create':
      return backup()
    case 'backup list':
      return backups()
    case 'backup download':
      return binary(readFileSync(archivePath(id)))
    case 'backup restore':
      if (!r.yes || !id) throw Error('请指定备份名称及 --yes')
      return restore(id)
    case 'export':
      return binary(exportData())
    case 'post list':
      return list('posts').map((p) => ({
        id: p.id,
        title: p.data.title,
        version: p.version,
        draft: p.data.draft,
        deleted: !!p.deleted,
      }))
    case 'post history':
      return db
        .prepare(
          'SELECT version,created,value FROM post_revisions WHERE id=? ORDER BY version DESC',
        )
        .all(id)
        .map((x) => ({ ...x, value: JSON.parse(String(x.value)) }))
    case 'post pull':
      return binary(zipSync(pack(required(get<Article>('posts', id)))))
    case 'post upload':
    case 'xiaoyu diary upload': {
      const diary = cmd !== 'post upload'
      const data = r.data
      let body = r.body || ''
      for (const [ref, bytes] of Object.entries(r.images || {})) {
        const file = await storeImage(Buffer.from(bytes, 'base64'), diary ? 'xiaoyu' : 'posts')
        if (data.image === ref) data.image = file.url
        body = mapImages(body, (src) => (src === ref ? file.url : src))
      }
      if (diary) {
        const old = data.id ? required(get<Diary>('xiaoyu_diaries', data.id)) : undefined
        const value = {
          externalId: old?.externalId || data.externalId || 'cli-' + id,
          title: data.title,
          content: body,
          mood: data.mood,
          weather: data.weather,
          publishedAt: new Date(data.publishedAt || data.published || Date.now()).toISOString(),
          assets: data.assets || [],
        }
        if (!old) return receive('diaries', value, 'cli')
        const { diarySchema } = await import('../src/server/content.ts')
        const edited = diarySchema.parse(value)
        return tx(() => {
          set('xiaoyu_diaries', old.id, {
            ...required(get<Diary>('xiaoyu_diaries', old.id)),
            ...edited,
          })
          return old.id
        })
      }
      return tx(() =>
        saveArticle(
          { id: slug.parse(id), body, data, version: 0, deleted: get('posts', id)?.deleted },
          r.version,
        ),
      )
    }
    case 'post purge':
      if (!r.yes || !get('posts', id)?.deleted) throw Error('仅可清除回收站文章，请指定 --yes')
      return tx(() => {
        db.prepare('DELETE FROM post_revisions WHERE id=?').run(id)
        return remove('posts', id)
      })
    case 'post publish':
    case 'post unpublish':
    case 'post delete':
    case 'post restore':
      return tx(() => {
        const p = required(get<Article>('posts', id))
        if (cmd === 'post delete' || cmd === 'post restore') p.deleted = cmd === 'post delete'
        else p.data.draft = cmd === 'post unpublish'
        return saveArticle(p, p.version)
      })
    case 'config pull':
      return settings()
    case 'profile pull':
      return author.parse(settings())
    case 'config push':
    case 'profile push': {
      const patch =
        cmd === 'config push'
          ? config.partial().strict().parse(r.data)
          : author.partial().strict().parse(r.data)
      return tx(() => {
        set('settings', 'main', config.parse({ ...settings(), ...patch }))
        return 'OK'
      })
    }
    case 'profile avatar':
    case 'config image': {
      const key = cmd === 'profile avatar' ? 'avatar' : z.enum(['day', 'night', 'logo']).parse(id)
      const file = await image(key === 'avatar' ? 'avatars' : 'banners')
      set('settings', 'main', { ...settings(), [key]: file.url })
      return file.url
    }
    case 'note set':
      set('settings', 'main', { ...settings(), note: id })
      return id
    case 'quote pull':
      return list('quotes').map((q) => q.text)
    case 'quote edit': {
      const row = required(get<{ id: number; text: string }>('quotes', id))
      set('quotes', id, { ...row, text: z.string().trim().min(1).parse(arg) })
      return row.id
    }
    case 'quote push': {
      const lines = z.array(z.string().trim().min(1)).min(1).parse(r.data)
      return tx(() => {
        for (const q of list('quotes')) remove('quotes', String(q.id))
        lines.forEach((text, i) => set('quotes', String(i + 1), { id: i + 1, text }))
        return lines.length
      })
    }
    case 'quote list':
      return list('quotes')
    case 'quote add':
      return tx(() => {
        const next = Math.max(0, ...list('quotes').map((q) => q.id)) + 1
        set('quotes', String(next), { id: next, text: id })
        return next
      })
    case 'quote remove':
      return remove('quotes', id)
    case 'about push':
      set('pages', 'about', r.body)
      return 'OK'
    case 'about pull':
      return get('pages', 'about')
    case 'friend add': {
      const url = new URL(web.parse(id))
      if (url.username || url.password) throw Error('网址不能包含凭据')
      set('friends', url.href, {
        name: fourth || url.hostname,
        url: url.href,
        description: extra,
        image: (await image('friends')).url,
      })
      return url.href
    }
    case 'friend list':
      return list('friends')
    case 'friend remove':
      return remove('friends', new URL(id).href)
    case 'project sync': {
      const data = await loadProjects(
        fetch,
        new URL(settings().github).pathname.replace(/^\/|\/$/g, ''),
      )
      return tx(() => {
        const previous = new Map(list('projects').map((x) => [x.url, x]))
        db.exec('DELETE FROM projects')
        for (const repo of data) {
          const old = previous.get(repo.url)
          set('projects', repo.name, {
            ...repo,
            hidden: !!old?.hidden,
            ...(old?.customDescription && {
              customDescription: old.customDescription,
              description: old.customDescription,
            }),
          })
        }
        return data.length
      })
    }
    case 'project describe': {
      const text = z.string().trim().min(1).max(500).parse(arg)
      return tx(() => {
        const repo = required(get<Record<string, unknown>>('projects', id))
        set('projects', id, { ...repo, description: text, customDescription: text })
        return id
      })
    }
    case 'project hide':
    case 'project show':
      set('projects', id, {
        ...required(get<Record<string, unknown>>('projects', id)),
        hidden: cmd === 'project hide',
      })
      return id
    case 'project list':
      return list('projects')
    case 'xiaoyu profile pull':
      return profile()
    case 'xiaoyu profile push':
      return receive('profile', r.data, 'cli')
    case 'xiaoyu status set':
      return receive('status', { state: id, text: arg }, 'cli')
    case 'xiaoyu animation upload': {
      const name = z
        .enum(['idle', 'blink', 'wave', 'happy', 'sleep', 'asleep', 'wake', 'enter'])
        .parse(id)
      const a = await image('xiaoyu')
      set('xiaoyu_animations', name, { name, url: a.url })
      return a.id
    }
    case 'xiaoyu asset upload':
      return image('xiaoyu')
    case 'xiaoyu diary private': {
      const { diarySchema, digest } = await import('../src/server/content.ts')
      const { randomUUID } = await import('node:crypto')
      return tx(() => {
        const data = diarySchema.parse(r.data)
        const hash = digest(JSON.stringify(data))
        const old = list<Diary>('xiaoyu_diaries').find((d) => d.externalId === data.externalId)
        if (old) {
          if (!old.hidden || old.deleted || old.hash !== hash) throw Error('conflict')
          return { id: old.id, duplicate: true }
        }
        const id = randomUUID()
        set('xiaoyu_diaries', id, { ...data, id, source: 'cli', hash, hidden: true })
        return { id, duplicate: false }
      })
    }
    case 'xiaoyu diary list':
      return list('xiaoyu_diaries')
    case 'xiaoyu diary hide':
    case 'xiaoyu diary unpublish':
    case 'xiaoyu diary restore':
    case 'xiaoyu diary delete':
    case 'xiaoyu diary publish': {
      const d = required(get<Diary>('xiaoyu_diaries', id))
      const action = cmd.split(' ').pop()
      if (action === 'restore' || action === 'delete') d.deleted = action === 'delete'
      else d.hidden = action !== 'publish'
      set('xiaoyu_diaries', id, d)
      return id
    }
    default:
      throw Error('未知命令')
  }
}
