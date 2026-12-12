import { writeFile } from 'node:fs/promises'
export async function loadProjects(request = fetch, user = 'caokitten') {
  if (!/^[a-z0-9-]{1,39}$/i.test(user)) throw Error('请填写 GitHub 个人主页地址')
  const projects = []
  for (let page = 1; ; page++) {
    const response = await request(
      'https://api.github.com/users/' +
        user +
        '/repos?type=owner&sort=pushed&per_page=100&page=' +
        page,
      {
        signal: AbortSignal.timeout(8000),
        headers: { 'User-Agent': 'caokitten-blog' },
        redirect: 'error',
      },
    )
    if (!response.ok) throw Error('GitHub HTTP ' + response.status)
    const rows = await response.json()
    for (const r of rows) {
      if (r.private !== false || r.fork || r.owner.login.toLowerCase() !== user.toLowerCase())
        continue
      projects.push({ name: r.name, description: r.description || '暂无仓库描述', url: r.html_url })
    }
    if (rows.length < 100) return projects
  }
}
if (process.argv.includes('--sync')) {
  try {
    const data = await loadProjects()
    await writeFile('src/data/projects.json', JSON.stringify(data, null, 2) + '\n')
    console.log('GitHub 已同步 ' + data.length + ' 个公开原创仓库')
  } catch (error) {
    console.warn('GitHub 同步失败，沿用本地快照。', error.message)
    if (!process.argv.includes('--fallback')) process.exitCode = 1
  }
}
