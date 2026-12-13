#!/usr/bin/env node
import { mapImages } from '../src/server/writing.ts'
import { Command } from 'commander'
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { readFileSync, writeFileSync, realpathSync, statSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, resolve, join, basename, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse, stringify } from 'yaml'
import { unzipSync } from 'fflate'
import type { RequestData } from './manage.ts'
const project = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const configFile = process.env.CK_CONFIG || join(homedir(), '.ck.yaml')
const program = new Command('ck')
  .description('小窝远程管理')
  .option('--local', '直接操作当前项目数据库')
  .option('--yes', '确认永久清除或恢复')
  .option('--out <path>', '输出路径')
  .option('--version-id <n>', '更新文章的基准版本')
function save(file: string, bytes: string | Uint8Array) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, bytes, { flag: 'wx', mode: 0o600 })
  console.log(file)
}
function call(req: RequestData) {
  const local = program.opts().local
  const args: string[] = []
  if (local) args.push('cli/server.ts')
  else {
    if (!existsSync(configFile)) throw Error('先运行 ck init <SSH别名> 或指定 --local')
    const { host, user, identity, port, directory, sshConfig } = parse(
      readFileSync(configFile, 'utf8'),
    ).server
    if (
      !/^[\w][\w.-]*$/.test(host || '') ||
      (user && !/^[\w][\w.-]*$/.test(user)) ||
      !/^\/[\w./-]+$/.test(directory) ||
      directory.includes('..')
    )
      throw Error('SSH 参数无效')
    args.push(
      '-T',
      '-o',
      'BatchMode=yes',
      '-o',
      'StrictHostKeyChecking=yes',
      '-o',
      'PasswordAuthentication=no',
    )
    if (sshConfig) args.push('-F', sshConfig)
    if (port) args.push('-p', String(port))
    if (identity) args.push('-i', identity.replace(/^~\//, homedir() + '/'))
    args.push(
      (user ? user + '@' : '') + host,
      'cd ' + directory + ' && docker compose exec -T app node cli/server.ts',
    )
  }
  const result = spawnSync(local ? process.execPath : 'ssh', args, {
    cwd: project,
    input: JSON.stringify(req),
    maxBuffer: 512 * 1024 * 1024,
    encoding: 'utf8',
    windowsHide: true,
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw Error(result.stderr || '连接失败')
  return JSON.parse(result.stdout)
}
function image(file: string) {
  if (statSync(file).size > 10485760) throw Error('图片不能超过 10 MiB')
  return readFileSync(file).toString('base64')
}
function checkSlug(id: string) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) throw Error('slug 请用小写英文、数字和短横线')
}
function upload(req: RequestData) {
  const input = realpathSync(req.args[0])
  const file = statSync(input).isDirectory() ? join(input, 'index.md') : input
  if (!file.endsWith('.md')) throw Error('仅支持 Markdown')
  const base = dirname(file)
  const src = readFileSync(file, 'utf8')
  const match = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(src)
  if (!match) throw Error('缺少 Markdown 元数据')
  const data = parse(match[1])
  const id = data.slug || (basename(file) === 'index.md' ? basename(base) : basename(file, '.md'))
  checkSlug(id)
  req.args = [id]
  req.data = data
  req.body = src.slice(match[0].length)
  const ver = program.opts().versionId ?? data.version
  if (ver !== undefined) {
    req.version = Number(ver)
    if (!Number.isSafeInteger(req.version)) throw Error('版本号无效')
  }
  req.images = {}
  const refs: string[] = [data.image]
  mapImages(req.body, (ref) => {
    refs.push(ref)
    return ref
  })
  for (const ref of new Set<string>(refs)) {
    if (!ref || /^\/media\/[a-f0-9]{64}$/.test(ref)) continue
    const path = realpathSync(resolve(base, decodeURIComponent(ref)))
    if (!path.startsWith(base + sep)) throw Error('图片必须位于文章目录内')
    req.images[ref] = image(path)
  }
}
function run(cmd: string, args: string[]) {
  const { out, yes } = program.opts()
  const [id, arg] = args
  if (cmd === 'init') {
    save(
      configFile,
      stringify({ server: { host: id || 'blog', directory: '/opt/caokitten-blog' } }),
    )
    return
  }
  if (cmd === 'post new') {
    checkSlug(id)
    save(
      out || join('src/content/posts', id, 'index.md'),
      '---\n' +
        stringify({
          title: id,
          published: new Date().toISOString().slice(0, 10),
          description: '',
          category: '随笔',
          tags: [],
          draft: true,
          pinned: false,
        }) +
        '---\n\n',
    )
    return
  }
  const req: RequestData = { cmd, args, yes }
  if (cmd === 'xiaoyu diary private') {
    req.data = parse(readFileSync(id, 'utf8'))
    req.args = []
  }
  if (cmd === 'post upload' || cmd === 'xiaoyu diary upload') upload(req)
  if (cmd === 'about push') req.body = readFileSync(id, 'utf8')
  else if (cmd.endsWith(' push')) req.data = parse(readFileSync(id, 'utf8'))
  if (['profile avatar', 'xiaoyu asset upload'].includes(cmd)) req.image = image(id)
  if (['friend add', 'config image', 'xiaoyu animation upload'].includes(cmd))
    req.image = image(arg)
  if (cmd === 'post pull') checkSlug(id)
  const result = call(req)
  if (cmd === 'backup download') {
    save(out || id || 'blog-backup.zip', Buffer.from(result.zip, 'base64'))
    return
  }
  if (cmd === 'post pull' || cmd === 'export') {
    const root = resolve(out || id)
    if (existsSync(root)) throw Error('输出目录已存在，请用 --out 指定新目录')
    const files = unzipSync(Buffer.from(result.zip, 'base64'))
    for (const [key, value] of Object.entries(files)) {
      const path = resolve(root, key)
      if (!path.startsWith(root + sep)) throw Error('无效归档路径')
      save(path, value)
    }
    return
  }
  const response =
    typeof result === 'string'
      ? result
      : cmd.endsWith(' pull')
        ? stringify(result)
        : JSON.stringify(result, null, 2)
  if (out) save(out, response)
  else console.log(response)
}
const commandList = [
  'init [host]',
  'status',
  'connect',
  'doctor',
  'export <dir>',
  'post new <slug>',
  'post upload <file>',
  'post pull <slug>',
  'post list',
  ...['publish', 'unpublish', 'delete', 'restore', 'purge', 'history'].map(
    (a) => 'post ' + a + ' <slug>',
  ),
  ...['config', 'profile', 'about', 'xiaoyu profile'].flatMap((a) => [
    a + ' pull',
    a + ' push <file>',
  ]),
  'config image <key> <file>',
  'profile avatar <file>',
  'note set <text>',
  'quote add <text>',
  'quote list',
  'quote pull',
  'quote push <file>',
  'quote edit <id> <text>',
  'quote remove <id>',
  'friend add <url> <image> <description> [name]',
  'friend list',
  'friend remove <url>',
  'project list',
  'project sync',
  'project describe <name> <text>',
  'project hide <name>',
  'project show <name>',
  'xiaoyu status set <state> [text]',
  'xiaoyu asset upload <image>',
  'xiaoyu animation upload <name> <image>',
  'xiaoyu diary upload <file>',
  'xiaoyu diary private <file>',
  'xiaoyu diary list',
  ...['hide', 'delete', 'restore', 'publish', 'unpublish'].map(
    (a) => 'xiaoyu diary ' + a + ' <id>',
  ),
  'backup create',
  'backup list',
  'backup download [name]',
  'backup restore <name>',
]
for (const mode of ['preview', 'lint'])
  program
    .command(mode + ' <files...>')
    .description('仅本机 · ' + (mode === 'preview' ? '隔离预览' : '检查文稿'))
    .action((files: string[]) => {
      const result = spawnSync(
        process.execPath,
        ['cli/writing.ts', mode, ...files.map((file) => resolve(file))],
        { cwd: project, stdio: 'inherit' },
      )
      if (result.error) throw result.error
      process.exitCode = result.status ?? 1
    })
for (const spec of commandList) {
  const cmd = spec.split(/ [<\[]/)[0]
  let node = program
  for (const part of cmd.split(' '))
    node = node.commands.find((c) => c.name() === part) || node.command(part)
  if (cmd !== spec) node.arguments(spec.slice(cmd.length + 1))
  node.action(() => run(cmd, node.args))
}
try {
  program.parse()
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  process.exitCode = 1
}
