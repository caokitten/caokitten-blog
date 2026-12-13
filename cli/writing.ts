import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  statSync,
  watch,
  existsSync,
  rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, basename, dirname, sep } from 'node:path'
import { mapImages, theme } from '../src/server/writing.ts'
import { markdown } from '../src/server/markdown.ts'
import { labels } from '../src/server/plugins.ts'
const preview = process.argv[2] === 'preview'
const files = process.argv
  .slice(3)
  .map((path) => realpathSync(statSync(path).isDirectory() ? resolve(path, 'index.md') : path))
const temp = mkdtempSync(resolve(tmpdir(), 'ck-preview-'))
Object.assign(process.env, {
  DATA_DIR: temp,
  BACKUP_DIR: resolve(temp, 'backups'),
  HOST: '127.0.0.1',
  PORT: process.env.CK_PORT || '4466',
  CORTICO_TOKEN: '',
  GITHUB_TOKENS: '',
})
const { db, get, tx } = await import('../src/server/db.ts')
const { meta, parseMd, saveArticle, storeImage, slug } = await import('../src/server/content.ts')
process.on('exit', () => {
  db.close()
  try {
    rmSync(temp, { recursive: true, force: true })
  } catch {}
})
function review(body: string, issues: string[]) {
  let fence = '',
    math = false,
    level = 1
  const lines = body.split(/\r?\n/)
  const stack: string[] = []
  for (const [i, line] of lines.entries()) {
    const warn = (s: string) => issues.push('正文 ' + (i + 1) + ' · ' + s)
    if (
      /[A-Za-z]:[\\/](?!\/)|file:\/\/|\/Users\/|\/home\/|gh[pousr]_\w{20}|github_pat_|BEGIN .*PRIVATE KEY|(?:password|token|secret)\s*[:=]\s*["']?[a-z0-9_-]{16}/i.test(
        line,
      )
    )
      warn('检查本机路径或敏感信息')
    const code = line.match(/^ {0,3}(`{3,}|~{3,})(.*)/)
    if (code) {
      if (!fence) {
        fence = code[1]
        if (!code[2].trim() || code[2].trim() === 'mermaid') warn('请标注语言或导出静态图')
      } else if (code[1].startsWith(fence)) fence = ''
      continue
    }
    if (fence || /^>/.test(line)) continue
    if (line.trim() === '$$') {
      math = !math
      continue
    }
    if (math) continue
    const plain = line.replace(/`[^`]*`/g, '')
    if (
      (plain.replace(/\\\$|\$\d+(?:\.\d+)?(?=\s|$)/g, '').match(/\$/g) || []).length % 2 &&
      /\$[^\d\s]/.test(plain)
    )
      warn('检查行内公式分隔符')
    if (/。(?:\s*$|\s*\|)/.test(plain) && (!lines[i + 1]?.trim() || /^(?:[-*|]|\d+\.)/.test(line)))
      warn('段尾句号')
    const h = /^(#+) /.exec(line)
    if (h) {
      if (h[1].length === 1 || h[1].length > level + 1) warn('标题层级')
      level = h[1].length
    }
    if (/^:::/.test(line)) {
      const kind = line.slice(3).trim().split(/\s/)[0]
      if (kind) {
        stack.push(kind)
        if (!Object.hasOwn(labels, kind)) warn('未知容器 ' + kind)
      } else if (!stack.pop()) warn('多余结束标记')
    }
    if (/<[/!]?[a-z][^>]*>|\[\[.+?\]\]|!\[[^\]]*\]\[/.test(plain))
      warn('不支持原始 HTML 或扩展链接')
    for (const m of plain.matchAll(/(?<!!)\[[^\]]*\]\(([^)]+)\)/g))
      if (!/^(?:https?:|mailto:|#|\/)/.test(m[1])) warn('本地附件链接')
    if (/^\|[ :|-]+\|$/.test(line)) {
      const rows: string[][] = []
      for (let n = i + 1; lines[n]?.startsWith('|'); n++) rows.push(lines[n].split('|'))
      line.split('|').forEach((a, j) => {
        if (!a.trim()) return
        const long = rows.some(
          (row) => (row[j] || '').trim().replace(/\$[^$]*\$/g, 'x').length > 14,
        )
        if (
          !a.trim().startsWith(':') ||
          (long && a.trim().endsWith(':')) ||
          (!long &&
            !a.trim().endsWith(':') &&
            !/说明|结果|含义|方向|场景|模型|预训练|作用/.test(lines[i - 1].split('|')[j]))
        )
          warn('检查第 ' + j + ' 列对齐，建议' + (long ? '左对齐' : '居中'))
      })
    }
  }
  if (fence || math || stack.length) issues.push('代码、公式或容器未闭合')
}
async function load(file: string) {
  const base = dirname(file)
  const { data, body } = parseMd(readFileSync(file, 'utf8'))
  const id = slug.parse(
    data.slug || (basename(file) === 'index.md' ? basename(base) : basename(file, '.md')),
  )
  meta.parse(data)
  const { issues } = await markdown(body, theme(data.style, data.category))
  for (const k of ['title', 'description', 'published', 'category', 'tags', 'draft', 'pinned'])
    if (data[k] == null) issues.push('缺少 ' + k)
  review(body, issues)
  const images = new Map<string, string>()
  mapImages(body, (r) => {
    images.set(r, r)
    return r
  })
  if (data.image) images.set(data.image, data.image)
  for (const ref of images.keys()) {
    try {
      const path = realpathSync(resolve(base, decodeURIComponent(ref)))
      if (
        !path.startsWith(base + sep) ||
        !/\.(png|jpe?g|webp|gif)$/i.test(path) ||
        statSync(path).size > 10485760
      )
        throw Error()
      images.set(ref, (await storeImage(readFileSync(path), 'posts')).url)
    } catch {
      issues.push('缺失、越界或格式错误的图片 ' + ref)
    }
  }
  console.log(id, issues.length ? issues.join('\n') : '检查通过')
  if (!preview) {
    if (issues.length) process.exitCode = 1
    return
  }
  data.draft = false
  data.image = images.get(data.image)
  const result = tx(() =>
    saveArticle(
      { id, data, body: mapImages(body, (r) => images.get(r) || r), version: 0 },
      get('posts', id)?.version,
    ),
  )
  process.env.CK_PREVIEW_REV = String(Date.now())
  console.log('http://127.0.0.1:' + process.env.PORT + result.url)
}
if (preview) {
  if (!existsSync('dist/server/entry.mjs')) throw Error('请在博客源码目录运行 pnpm build')
  await import('../src/server/seed.ts')
}
for (const file of files) {
  await load(file)
  if (preview) {
    let timer: NodeJS.Timeout
    let pending = Promise.resolve()
    watch(dirname(file), { recursive: true }, (_, name) => {
      if (!name || !/\.(md|jpg|jpeg|webp|png|gif)$/i.test(name)) return
      clearTimeout(timer)
      timer = setTimeout(() => {
        pending = pending.then(() => load(file)).catch((e) => console.error(e.message))
      }, 300)
    })
  }
}
if (preview) {
  process.once('SIGINT', () => process.exit())
  const entry = '../dist/server/entry.mjs'
  await import(entry)
}
