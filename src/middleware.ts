import { defineMiddleware } from 'astro:middleware'
export const onRequest = defineMiddleware(async (_, next) => {
  const result = await next()
  if (!result.headers.has('cache-control')) result.headers.set('cache-control', 'no-store')
  return result
})
