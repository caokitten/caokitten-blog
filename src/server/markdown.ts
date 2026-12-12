import MarkdownIt from 'markdown-it'
import anchor from 'markdown-it-anchor'
import { codeToHtml, bundledLanguages } from 'shiki'
export async function markdown(body: string) {
  const md = new MarkdownIt({ html: false }).use(anchor, {
    slugify: (s: string) => s.trim().replace(/[^\p{L}\p{N}_-]+/gu, '-') || 'section',
  })
  md.renderer.rules.image = (tokens, i, options, _env, self) => {
    const src = tokens[i].attrGet('src') || ''
    if (!/^\/media\/[a-f0-9]{64}$/.test(src)) return md.utils.escapeHtml(tokens[i].content)
    tokens[i].attrSet('alt', tokens[i].content)
    return self.renderToken(tokens, i, options)
  }
  const tokens = md.parse(body, {})
  const headings: { text: string; depth: number; slug: string }[] = []
  const blocks = new Map<number, string>()
  for (const [i, t] of tokens.entries()) {
    if (t.type === 'heading_open')
      headings.push({
        text: tokens[i + 1].content,
        depth: Number(t.tag[1]),
        slug: t.attrGet('id')!,
      })
    if (t.type === 'fence') {
      const lang = t.info.trim().split(/\s/)[0]
      blocks.set(
        i,
        await codeToHtml(t.content, {
          theme: 'github-dark',
          lang: Object.hasOwn(bundledLanguages, lang) ? lang : 'text',
        }),
      )
    }
  }
  md.renderer.rules.fence = (_, i) => blocks.get(i)!
  return { headings, html: md.renderer.render(tokens, md.options, {}) }
}
