import { list, settings } from '../server/db'
import type { Article } from '../server/content'
export type Post = Article
export function index() {
  const posts = list<Post>('posts')
    .filter((p) => !p.deleted && !p.data.draft)
    .sort((a, b) => b.data.published.localeCompare(a.data.published))
  const categories = [...new Set([...settings().categories, ...posts.map((p) => p.data.category)])]
  const tags = [...new Set(posts.flatMap((p) => p.data.tags))]
  return { posts, categories, tags }
}
export const stamp = (p: Post) => p.data.published.slice(0, 10)
export const minutes = (p: Post) => Math.max(1, Math.ceil(p.body.replace(/\s/g, '').length / 350))
export const path = (p: Post) => '/posts/' + p.id + '/'
export const categoryPath = (name: string) =>
  name ? '/categories/' + encodeURIComponent(name) + '/' : '/'
export const tagPath = (name: string) => '/tags/' + encodeURIComponent(name) + '/'
