import assert from 'node:assert/strict'
import { markdown } from '../src/server/markdown.ts'
import { mapImages, styles, theme, readable } from '../src/server/writing.ts'
import { labels } from '../src/server/plugins.ts'
import icons from '../src/assets/writing/index.json' with { type: 'json' }
assert.equal(icons.length, 156)
for (const style of styles) {
  const group = icons.filter((i) => i.id === style)
  assert.equal(new Set(group.map((i) => i.key)).size, 26)
  const result = await markdown(group.map((i) => ':icon[' + i.key + ']').join(' '), style)
  assert.deepEqual(result.issues, [])
  assert.equal(result.html.match(/<svg/g).length, 26)
}
assert.equal(theme(undefined, '生活'), 'diary')
assert.equal(theme(undefined, '随笔'), 'essay')
assert.equal(theme(undefined, '技术'), 'code')
const blocks = Object.keys(labels)
  .map((k) => '::: ' + k + ' <script>\n- [x] ==done==\n\n$x$\n:::\n')
  .join('\n')
const { html, headings } = await markdown(
  '## :icon[concept] 概念\n\n' +
    blocks +
    '\n> [!CAUTION]\n> info\n\n$5 and $10\n\n`$x$`\n\n脚注[^1]\n\n[^1]: 来源\n\n```text\n$y$\n```',
)
assert.equal(headings[0].text, '概念')
assert.equal(html.match(/data-tex=/g).length, 11)
for (const fragment of [
  '<details',
  '<summary',
  '<mark>',
  'checkbox',
  'footnote-ref',
  'hint danger',
  '$5 and $10',
  '<code>$x$</code>',
])
  assert(html.includes(fragment), fragment)
assert(!html.includes('<script>'))
const error = await markdown(
  '$\\frac{$ :icon[bad/missing] $\\includegraphics{https://example.org}$',
)
assert(error.issues.length >= 2)
assert(!error.html.includes('<img'))
const url = '/media/' + 'a'.repeat(64)
const mapped = mapImages(
  '![a](img.png "标题") ![b](img.png)\n\n```text\n![c](img.png)\n```',
  () => url,
)
assert(mapped.includes('![c](img.png)'))
assert.equal((await markdown(mapped)).html.match(/<figure>/g).length, 2)
assert.equal(readable('::: tip 提示\n:icon[tip] 正文\n:::\n下一段'), '提示\n 正文\n\n下一段')
console.log('Markdown OK')

for (const style of styles) {
  const article = await markdown(
    String.raw`## A

| $\hat y$ |
|:---:|
| $x$ |

## B`,
    style,
  )
  assert.equal(article.html.match(/section-divider/g)?.length, 1)
  assert.equal(article.html.match(/cell-math/g)?.length, 2)
  assert(!article.html.includes('data-tex'))
}
