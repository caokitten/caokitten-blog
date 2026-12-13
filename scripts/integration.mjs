import { DatabaseSync } from 'node:sqlite'
import { spawn, execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium } from 'playwright-core'
const base = resolve('.cache/integration-' + Date.now())
fs.mkdirSync(base, { recursive: true })
const port = 4458,
  origin = 'http://127.0.0.1:' + port
const token = randomBytes(32).toString('hex')
const env = {
  ...process.env,
  HOST: '127.0.0.1',
  PORT: String(port),
  CORTICO_TOKEN: token,
  DATA_DIR: base + '/data',
  BACKUP_DIR: base + '/backups',
}
const cli = (...args) =>
  execFileSync(process.execPath, ['cli/index.ts', '--local', ...args], {
    env,
    encoding: 'utf8',
    stdio: 'pipe',
  }).trim()
const seed = () => execFileSync(process.execPath, ['src/server/seed.ts'], { env })
seed()
const server = spawn(process.execPath, ['dist/server/entry.mjs'], { env, stdio: 'inherit' })
let browser
try {
  const get = async (path, code = 200, opts = {}) => {
    const res = await fetch(origin + path, opts)
    assert.equal(res.status, code, path + ' ' + res.status)
    return res.text()
  }
  for (let i = 0; i < 50; i++) {
    try {
      await get('/api/v1/health')
      break
    } catch {
      await sleep(200)
    }
  }
  for (const path of [
    '/',
    '/archive/',
    '/posts/hello/',
    '/categories/技术/',
    '/tags/Astro/',
    '/projects/',
    '/friends/',
    '/about/',
    '/xiaoyu/',
    '/xiaoyu/diary/',
    '/sitemap.xml',
    '/sitemap-index.xml',
  ])
    await get(path)
  assert.deepEqual(
    JSON.parse(cli('post', 'list')).map((p) => p.id),
    ['hello'],
  )
  fs.writeFileSync(
    base + '/draft.md',
    '---\ntitle: 草稿专用\npublished: 2026-12-13\ncategory: 技术\ndraft: true\n---\n草稿内容',
  )
  cli('post', 'upload', base + '/draft.md')
  await get('/posts/draft/', 404)
  await get('/no-such-page/', 404)
  assert(!(await get('/sitemap.xml')).includes('/posts/draft/'))
  assert.equal(await get('/search.json?q=草稿专用'), '[]')
  assert((await get('/search.json?q=命令行指南')).includes('/posts/hello/'))
  cli('quote', 'pull', '--out', base + '/quotes.yaml')
  cli('quote', 'edit', '1', '语料测试')
  assert((await get('/')).includes('语料测试'))
  cli('quote', 'push', base + '/quotes.yaml')
  assert(!(await get('/')).includes('语料测试'))
  // Create fixtures in an order that differs from both slug and publish-time order.
  const addPost = (id, published) => {
    const file = base + '/' + id + '.md'
    fs.writeFileSync(file, `---\ntitle: ${id}\npublished: ${published}\n---\n排序测试`)
    cli('post', 'upload', file)
  }
  addPost('order-mid', '2025-05-01T12:00:00Z')
  addPost('order-a', '2025-05-01')
  addPost('order-z', '2025-05-01')
  addPost('order-b', '2025-05-01')
  const fixtures = new DatabaseSync(env.DATA_DIR + '/blog.db')
  try {
    fixtures.exec("UPDATE post_revisions SET created='2025-05-01 01:00:00' WHERE id LIKE 'order-%'")
  } finally {
    fixtures.close()
  }
  const checkArchive = async () => {
    const html = await get('/archive/')
    const links = [...html.matchAll(/href="\/posts\/(order-[a-z]+)\/"/g)]
    assert.deepEqual(
      links.map((m) => m[1]),
      ['order-mid', 'order-b', 'order-z', 'order-a'],
    )
  }
  await checkArchive()
  cli('post', 'pull', 'order-a', '--out', base + '/edited')
  fs.appendFileSync(base + '/edited/index.md', '更新正文')
  cli('post', 'upload', base + '/edited')
  await checkArchive()
  for (const id of ['order-mid', 'order-a', 'order-z', 'order-b']) cli('post', 'delete', id)
  console.log('Archive order OK')
  console.log('SSR OK')
  const path = base + '/testing'
  fs.mkdirSync(path)
  fs.copyFileSync('public/caokitten.jpg', path + '/pic.jpg')
  fs.writeFileSync(
    path + '/index.md',
    '---\nstyle: academy\ntitle: 我是测试\npublished: 2026-12-13\ncategory: 新分类\ntags: [检索]\nimage: ./pic.jpg\n---\n## 内容\n![图片](./pic.jpg "图注")\n\n<script>alert(1)</script>',
  )
  cli('post', 'upload', path)
  assert((await get('/')).includes('我是测试'))
  assert((await get('/search.json?q=检索')).includes('testing'))
  assert(!(await get('/posts/testing/')).includes('<script>alert(1)</script>'))
  assert.throws(() => cli('post', 'upload', path))
  cli('post', 'pull', 'testing', '--out', base + '/pulled')
  cli('post', 'upload', base + '/pulled')
  assert.equal(JSON.parse(cli('post', 'history', 'testing')).length, 2)
  for (const pageSize of [1, 8]) {
    fs.writeFileSync(base + '/pagination.yaml', 'pageSize: ' + pageSize)
    cli('config', 'push', base + '/pagination.yaml')
    if (pageSize === 1) await get('/page/2/')
  }
  const snap = cli('backup', 'create')
  cli('post', 'delete', 'testing')
  await get('/posts/testing/', 404)
  assert.equal(await get('/search.json?q=我是测试'), '[]')
  cli('backup', 'restore', snap, '--yes')
  assert.match(await get('/posts/testing/'), /data-writing="academy"/)
  assert.match(await get('/posts/testing/'), /<figcaption>图注/)
  cli('post', 'unpublish', 'testing')
  await get('/posts/testing/', 404)
  cli('post', 'publish', 'testing')
  cli('post', 'delete', 'testing')
  cli('post', 'restore', 'testing')
  cli('note', 'set', '确认立即更新')
  seed()
  assert((await get('/')).includes('确认立即更新'))
  cli('export', base + '/export')
  assert.match(fs.readFileSync(base + '/export/posts/testing/index.md', 'utf8'), /style: academy/)
  console.log('CLI + restore OK')
  const api = (key, data, status = 200, method = 'POST', secret = token) =>
    get('/api/v1/integrations/xiaoyu/' + key, status, {
      method,
      headers: {
        Authorization: 'Bearer ' + secret,
        'Content-Type': Buffer.isBuffer(data) ? 'image/webp' : 'application/json',
      },
      body: Buffer.isBuffer(data) ? data : JSON.stringify(data),
    })
  await api('profile', { name: '小鱼' }, 401, 'PUT', 'bad')
  await api('profile', { name: '小鱼', admin: true }, 400, 'PUT')
  await api('profile', { name: '小鱼', bio: '## 测试名片' }, 200, 'PUT')
  await api('status', { state: 'happy', text: '测试状态' }, 200, 'PUT')
  const img = JSON.parse(await api('assets', fs.readFileSync('public/avatar.webp'), 201))
  const input = {
    externalId: 'integration',
    title: '日记测试',
    content: '这是一篇测试日记',
    publishedAt: new Date().toISOString(),
    assets: [img.id],
  }
  const { id } = JSON.parse(await api('diaries', input, 201))
  const file = base + '/private.json'
  const createPrivate = (data) => {
    fs.writeFileSync(file, JSON.stringify(data))
    return JSON.parse(cli('xiaoyu', 'diary', 'private', file))
  }
  assert.throws(() => createPrivate(input))
  const secretEntry = { ...input, externalId: 'private-test', content: '仅管理员可读', assets: [] }
  const first = createPrivate(secretEntry)
  assert.equal(first.duplicate, false)
  assert.deepEqual(createPrivate(secretEntry), { id: first.id, duplicate: true })
  assert.throws(() => createPrivate({ ...secretEntry, title: '冲突' }))
  const stored = JSON.parse(cli('xiaoyu', 'diary', 'list')).find((d) => d.id === first.id)
  assert.equal(stored.hidden, true)
  assert.equal(stored.content, secretEntry.content)
  await api('diaries', secretEntry)
  await get('/api/v1/xiaoyu/diaries/' + first.id, 404)
  await get('/xiaoyu/diary/' + first.id + '/', 404)
  for (const path of [
    '/api/v1/xiaoyu/diaries',
    '/xiaoyu/',
    '/xiaoyu/diary/',
    '/sitemap.xml',
    '/search.json?q=仅管理员可读',
  ]) {
    const page = await get(path)
    assert(!page.includes(first.id) && !page.includes(secretEntry.content))
  }
  cli('xiaoyu', 'diary', 'delete', first.id)
  assert.throws(() => createPrivate(secretEntry))
  assert.equal(JSON.parse(await api('diaries', input)).id, id)
  await api('diaries', { ...input, title: '冲突' }, 409)
  await api('diaries', { ...input, content: '<script>alert(1)</script>' }, 400)
  await get('/xiaoyu/diary/' + id + '/')
  await get('/api/v1/xiaoyu/diaries/' + id)
  cli('xiaoyu', 'diary', 'hide', id)
  await api('diaries', input)
  await get('/api/v1/xiaoyu/diaries/' + id, 404)
  await get('/xiaoyu/diary/' + id + '/', 404)
  assert(!(await get('/sitemap.xml')).includes(id))
  await api('status', { state: 'idle' }, 200, 'PUT')
  console.log('Cortico OK')
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ baseURL: origin })
  page.setDefaultTimeout(5500)
  page.on('pageerror', console.error)
  for (const width of [375, 768, 886, 954, 1440, 1920]) {
    await page.setViewportSize({ width, height: 850 })
    await page.goto('/')
    await page.locator('.pet a').waitFor()
    await page.waitForSelector('.compact img[src$="cling.gif"]')
    assert.equal(await page.locator('.pet button').count(), 0)
    if (width === 886) {
      await page.evaluate(() => (localStorage.fishHidden = 'false'))
      await page.reload()
      await page.waitForSelector('.compact canvas')
      const bounds = await page.locator('.compact').boundingBox()
      assert(Math.abs(bounds.x) < 1 && Math.abs(bounds.y + bounds.height - 850) < 1)
      await page.screenshot({ path: '.cache/compact.png' })

      assert.equal(await page.locator('.compact [title]').count(), 0)
      await page.click('.compact a')
      await page.waitForURL('**/xiaoyu/')
      await page.evaluate(() => localStorage.removeItem('fishHidden'))
      await page.goto('/')
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.screenshot({ path: '.cache/v2-' + width + '.jpg' })
  }
  await page.keyboard.press('/')
  await page.fill('dialog input', '命令行指南')
  await page.locator('dialog a').first().waitFor()
  await page.keyboard.press('Escape')
  await page.click('.pet a')
  await page.waitForURL('**/xiaoyu/')
  await page.waitForTimeout(500)
  await page.screenshot({ path: '.cache/room.jpg' })
  await page.goto('/')

  await page.reload()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForSelector('.pet img[src$="still.webp"]')
  await page.locator('.compact a').press('Enter')
  await page.waitForURL('**/xiaoyu/')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  for (const route of ['/posts/hello/', '/archive/', '/about/', '/friends/', '/projects/']) {
    await page.goto(route)
    await page.waitForSelector('.compact')
    assert(!(await page.locator('footer').innerText()).includes('Powered'))
  }
  await api('status', { state: 'sleeping' }, 200, 'PUT')
  await page.goto('/xiaoyu/')
  await page.waitForSelector('.standing img[src$="/sleep.gif"]')
  assert.equal(await page.locator('.pet').count(), 0)
  await page.waitForSelector('.standing img[src$="/asleep.gif"]')
  await page.waitForTimeout(2700)
  await page.click('.standing:has(img[src$="/asleep.gif"])')
  await page.waitForSelector('.standing img[src$="/wake.gif"]')
  await page.waitForSelector('.standing img[src$="/idle.gif"]')
  console.log('Browser OK')
} finally {
  server.kill()
  await browser?.close()
}
