import { defineMiddleware } from 'astro:middleware'
export const onRequest = defineMiddleware(async (ctx, next) => {
  if (ctx.url.pathname === '/__ck_revision' && process.env.CK_PREVIEW_REV)
    return new Response(process.env.CK_PREVIEW_REV, { headers: { 'Cache-Control': 'no-store' } })
  const result = await next()
  if (!result.headers.has('cache-control')) result.headers.set('cache-control', 'no-store')
  return result
})
