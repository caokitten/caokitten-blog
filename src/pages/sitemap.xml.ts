import { index, path, categoryPath, tagPath } from '../utils/posts'
import { diaries, settings } from '../server/db'
import type { APIRoute } from 'astro'
export const GET: APIRoute = ({ site }) => {
  const { posts, categories, tags } = index()
  const pages = [
    '/archive/',
    '/about/',
    '/friends/',
    '/projects/',
    '/xiaoyu/',
    '/xiaoyu/diary/',
    ...posts.map(path),
    ...diaries().map((d) => '/xiaoyu/diary/' + d.id + '/'),
  ]
  function group(prefix: string, count: number) {
    pages.push(prefix)
    for (let n = 2; n <= Math.ceil(count / settings().pageSize); n++)
      pages.push(prefix + 'page/' + n + '/')
  }
  group('/', posts.length)
  categories.forEach((c) =>
    group(categoryPath(c), posts.filter((p) => p.data.category === c).length),
  )
  tags.forEach((t) => group(tagPath(t), posts.filter((p) => p.data.tags.includes(t)).length))
  return new Response(
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      pages
        .map((p) => '<url><loc>' + new URL(p, process.env.SITE_URL || site).href + '</loc></url>')
        .join('') +
      '</urlset>',
    { headers: { 'content-type': 'application/xml' } },
  )
}
