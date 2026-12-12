import { get } from '../../server/db'
import { assetPath } from '../../server/content'
import { readFileSync } from 'node:fs'
import type { APIRoute } from 'astro'
export const GET: APIRoute = ({ params }) => {
  const id = params.id!
  const a = get('assets', id)
  if (!a) return new Response(null, { status: 404 })
  return new Response(new Uint8Array(readFileSync(assetPath(id))), {
    headers: {
      'Content-Type': 'image/' + a.format,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
}
