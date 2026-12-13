import { db, settings } from '../server/db'
import type { Article } from '../server/content'
export type Post = Article
export function index() {
  // Date-only posts share midnight. Use the first revision, never the latest edit.
  // SQLite timestamps have second precision, so rowid breaks same-second ties.
  const posts = db
    .prepare(
      `SELECT p.value FROM posts p
       LEFT JOIN post_revisions r ON r.id = p.id AND r.version = 1
       ORDER BY json_extract(p.value, '$.data.published') DESC,
                r.created DESC, r.rowid DESC, p.id ASC`,
    )
    .all()
    .map((row): Post => JSON.parse(String(row.value)))
    .filter((p) => !p.deleted && !p.data.draft)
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
