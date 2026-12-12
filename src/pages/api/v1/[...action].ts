import type { APIRoute } from 'astro'
import { timingSafeEqual } from 'node:crypto'
import { diaries, profile, status, log, db } from '../../../server/db'
import { receive, storeImage } from '../../../server/content'
const hits: number[] = []
const fail = (status: number) => Response.json({ error: status }, { status })
export const ALL: APIRoute = async ({ params, request }) => {
  const path = params.action?.replace(/\/$/, '') || ''
  const method = request.method
  if (method === 'GET') {
    if (path === 'health') return Response.json({ ok: !!db.prepare('SELECT 1').get() })
    if (path === 'xiaoyu/profile') return Response.json(profile())
    if (path === 'xiaoyu/status') return Response.json(status())
    if (path === 'xiaoyu/diaries') return Response.json(diaries())
    if (path.startsWith('xiaoyu/diaries/')) {
      const item = diaries().find((d) => 'xiaoyu/diaries/' + d.id === path)
      if (item) return Response.json(item)
    }
    return fail(404)
  }
  const kind = path.match(/^integrations\/xiaoyu\/(diaries|assets|profile|status)$/)?.[1]
  if (!kind || method !== (['profile', 'status'].includes(kind) ? 'PUT' : 'POST')) return fail(405)
  const token = process.env.CORTICO_TOKEN
  if (!token || token.length < 32) return fail(503)
  const a = Buffer.from(request.headers.get('authorization') || ''),
    b = Buffer.from('Bearer ' + token)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return fail(401)
  const now = Date.now()
  while (hits.length && hits[0] < now - 60000) hits.shift()
  if (hits.length >= 60) return fail(429)
  hits.push(now)
  try {
    const type = request.headers.get('content-type')?.split(';')[0]
    if (
      kind === 'assets'
        ? !/^image\/(jpeg|png|gif|webp)$/.test(type || '')
        : type !== 'application/json'
    )
      return fail(415)
    const chunks: Uint8Array[] = []
    let size = 0
    const reader = request.body?.getReader()
    if (!reader) return fail(400)
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > (kind === 'assets' ? 10485760 : 262144)) {
        await reader.cancel()
        return fail(413)
      }
      chunks.push(value)
    }
    const body = Buffer.concat(chunks)
    if (kind === 'assets') {
      const { id, url } = await storeImage(body, 'xiaoyu')
      log('cortico assets')
      return Response.json({ id, url }, { status: 201 })
    }
    const result = receive(kind, JSON.parse(body.toString('utf8')), 'cortico')
    return Response.json(result, { status: kind === 'diaries' && !result.duplicate ? 201 : 200 })
  } catch (e) {
    log('cortico rejected ' + kind)
    return fail(e instanceof Error && e.message === 'conflict' ? 409 : 400)
  }
}
