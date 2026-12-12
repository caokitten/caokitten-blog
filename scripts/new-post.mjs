import { mkdir, writeFile } from 'node:fs/promises'
const slug = process.argv[2]
if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug))
  throw Error('请使用小写英文、数字和短横线，例如 pnpm new-post first-note')
const dir = 'src/content/posts/' + slug
await mkdir(dir, { recursive: true })
const date = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' })
await writeFile(
  dir + '/index.md',
  `---
title: ${slug}
published: ${date}
description: ""
category: 随笔
tags: []
draft: true
pinned: false
# image: ./cover.webp
---

## 开始写作
`,
  { flag: 'wx' },
)
console.log(dir + '/index.md')
