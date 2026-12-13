import type MarkdownIt from 'markdown-it'
import container from 'markdown-it-container'
import footnote from 'markdown-it-footnote'
import mark from 'markdown-it-mark'
import { tex } from '@mdit/plugin-tex'
import katex from 'katex'
import { readFileSync } from 'node:fs'
import icons from '../assets/writing/index.json' with { type: 'json' }
const library = new Map(
  icons.map(({ id, key, color }) => [
    id + '/' + key,
    { color, svg: readFileSync('src/assets/writing/' + id + '/' + key + '.svg', 'utf8') },
  ]),
)
export const labels = {
  note: '说明',
  tip: '技巧',
  important: '重点',
  warning: '注意',
  danger: '风险',
  concept: '概念',
  example: '示例',
  question: '思考',
  exercise: '练习',
  summary: '小结',
  details: '展开查看',
}
export function enhance(md: MarkdownIt, style: string, issues: string[]) {
  const esc = md.utils.escapeHtml
  function icon(name: string) {
    const ref = name.includes('/') ? name : style + '/' + name
    const key = name.split('/').pop()!
    const item = library.get(ref)
    if (!item) issues.push('图标未收录 ' + ref)
    const entry = item || library.get('code/' + key)
    return entry
      ? '<span class="symbol" aria-hidden="true" style="--symbol:#' +
          entry.color +
          '">' +
          entry.svg +
          '</span>'
      : esc(key)
  }
  const formula = (s: string, display: boolean, interactive = true) => {
    try {
      const html = katex.renderToString(s, {
        displayMode: display,
        trust: false,
        throwOnError: true,
        maxExpand: 500,
        maxSize: 20,
        strict: 'ignore',
      })
      if (!interactive) return '<span class="cell-math">' + html + '</span>'
      const tag = display ? 'div' : 'span'
      return (
        '<' +
        tag +
        ' class="equation" tabindex="0" role="button" title="复制 LaTeX" data-tex="' +
        esc(s) +
        '">' +
        html +
        '</' +
        tag +
        '>'
      )
    } catch {
      issues.push('公式错误 ' + s.slice(0, 60))
      return '<code class="bad-math">公式错误 · ' + esc(s) + '</code>'
    }
  }
  md.use(mark)
    .use(footnote as unknown as typeof mark)
    .use(tex, { render: (s: string, display: boolean) => formula(s, display) })
  md.renderer.rules.cell_math = (tokens, i) => formula(tokens[i].content, false, false)
  md.renderer.rules.heading_open = (tokens, i, options, _, self) => {
    const divider = tokens[i].meta?.divider
      ? '<div class="section-divider" aria-hidden="true">' + icon('break') + '</div>'
      : ''
    return divider + self.renderToken(tokens, i, options)
  }
  md.inline.ruler.before('text', 'symbol', (state, silent) => {
    if (state.src[state.pos] !== ':') return false
    const match = /^:icon\[([\w-]+(?:\/[\w-]+)?)\]/.exec(state.src.slice(state.pos))
    if (!match) return false
    if (!silent) state.push('symbol', '', 0).content = match[1]
    state.pos += match[0].length
    return true
  })
  md.renderer.rules.symbol = (ts, i) => icon(ts[i].content)
  function open(kind: string, title = '') {
    if (kind === 'details')
      return '<details class="hint"><summary>' + esc(title || labels.details) + '</summary>'
    return (
      '<section class="hint ' +
      kind +
      '"><strong>' +
      icon(kind) +
      esc(title || labels[kind as keyof typeof labels]) +
      '</strong>'
    )
  }
  for (const kind of Object.keys(labels)) {
    md.use(container as unknown as (md: MarkdownIt, name: string, opts: object) => void, kind, {
      render: (ts: any[], i: number) =>
        ts[i].nesting === 1
          ? open(kind, ts[i].info.trim().slice(kind.length).trim())
          : kind === 'details'
            ? '</details>'
            : '</section>',
    })
  }
  md.core.ruler.after('inline', 'article', (state) => {
    const ts = state.tokens
    let chapter = false
    const quotes: number[] = []
    const raw = (t: (typeof ts)[number], s: string) => {
      t.type = 'html_block'
      t.content = s
    }
    for (const [i, t] of ts.entries()) {
      if (t.type === 'heading_open' && t.tag === 'h2' && !t.level) {
        t.meta = { divider: chapter && ts[i - 1]?.type !== 'hr' }
        chapter = true
      }
      if (t.type === 'inline' && ['th_open', 'td_open'].includes(ts[i - 1]?.type)) {
        for (const child of t.children || [])
          if (child.type === 'math_inline') child.type = 'cell_math'
      }
      if (t.type === 'blockquote_open') quotes.push(i)
      if (t.type === 'blockquote_close') {
        const j = quotes.pop()!
        const first = ts[j + 2]?.children?.[0]
        const m =
          first?.type === 'text' &&
          /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i.exec(first.content)
        if (m && first && ts[j + 1].type === 'paragraph_open') {
          first.content = first.content.slice(m[0].length)
          raw(ts[j], open(m[1].toLowerCase().replace('caution', 'danger')))
          raw(t, '</section>')
        }
      }
      if (t.type !== 'inline' || ts[i - 1]?.type !== 'paragraph_open') continue
      const children = t.children || []
      const first = children[0]
      if (
        ts[i - 2]?.type === 'list_item_open' &&
        first?.type === 'text' &&
        /^\[[ xX]\] /.test(first.content)
      ) {
        const box = new state.Token('html_inline', '', 0)
        box.content =
          '<input type="checkbox" disabled ' + (first.content[1] === ' ' ? '' : 'checked') + '> '
        first.content = first.content.slice(4)
        children.unshift(box)
      }
      if (
        children.some((c) => c.type === 'image') &&
        children.every(
          (c) =>
            c.type === 'image' ||
            c.type === 'softbreak' ||
            (c.type === 'text' && !c.content.trim()),
        )
      ) {
        raw(ts[i - 1], '<div class="pictures">')
        raw(ts[i + 1], '</div>')
        for (const c of children) if (c.type === 'image') c.meta = { figure: true }
      }
    }
  })
  md.renderer.rules.image = (ts, i) => {
    const t = ts[i],
      src = t.attrGet('src') || '',
      title = esc(t.attrGet('title') || ''),
      alt = esc(t.content)
    const image = /^\/media\/[a-f0-9]{64}$/.test(src)
      ? '<img loading="lazy" src="' + src + '" alt="' + alt + '">'
      : alt
    return t.meta?.figure
      ? '<figure>' + image + (title ? '<figcaption>' + title + '</figcaption>' : '') + '</figure>'
      : image
  }
}
