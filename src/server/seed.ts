import { mapImages } from './writing.ts'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { defaults, get, set, tx } from './db.ts'
import { parseMd, saveArticle, storeImage } from './content.ts'
import quotes from '../data/quotes.ts'
export async function seed() {
  if (get('settings')) return
  const posts: Parameters<typeof saveArticle>[0][] = []
  const base = 'src/content/posts'
  for (const id of readdirSync(base)) {
    if (!existsSync(join(base, id, 'index.md'))) continue
    const { data, body } = parseMd(readFileSync(join(base, id, 'index.md'), 'utf8'))
    if (data.image)
      data.image = (await storeImage(readFileSync(join(base, id, data.image)), 'posts')).url
    const resources = new Map<string, string>()
    mapImages(body, (ref) => {
      resources.set(ref, ref)
      return ref
    })
    for (const ref of resources.keys()) {
      if (!/^\.\/images\/[\w.-]+\.(?:png|webp|jpe?g|gif)$/i.test(ref)) continue
      resources.set(ref, (await storeImage(readFileSync(join(base, id, ref)), 'posts')).url)
    }
    posts.push({ id, data, body: mapImages(body, (ref) => resources.get(ref)!), version: 0 })
  }
  tx(() => {
    if (get('settings')) return
    set('settings', 'main', defaults)
    set('pages', 'about', readFileSync('src/content/about/README.md', 'utf8'))
    set('xiaoyu_profile', 'main', { name: '小鱼', english: 'Xiaoyu' })
    for (const name of ['friends', 'projects'] as const)
      for (const item of JSON.parse(readFileSync('src/data/' + name + '.json', 'utf8')))
        set(name, name === 'friends' ? item.url : item.name, item)
    quotes.forEach((text, i) => set('quotes', String(i + 1), { id: i + 1, text }))
    posts.forEach((p) => saveArticle(p))
  })
}
await seed()
