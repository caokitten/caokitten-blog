import { readable } from '../server/writing'
import { index, path } from '../utils/posts'
import type { APIRoute } from 'astro'
export const GET: APIRoute = ({ url }) => {
  const q = url.searchParams.get('q')?.trim().toLowerCase()
  return Response.json(
    q
      ? index()
          .posts.filter((p) =>
            [p.data.title, p.data.description, p.data.category, ...p.data.tags, p.body].some((s) =>
              readable(s).toLowerCase().includes(q),
            ),
          )
          .slice(0, 50)
          .map((p) => ({ title: p.data.title, url: path(p) }))
      : [],
  )
}
