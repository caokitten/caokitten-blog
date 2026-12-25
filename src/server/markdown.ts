import { enhance } from './plugins.ts'
import { readable } from './writing.ts'
import MarkdownIt from 'markdown-it'
import anchor from 'markdown-it-anchor'
import { codeToHtml, bundledLanguages, createCssVariablesTheme } from 'shiki'
const syntaxTheme = createCssVariablesTheme({})
export async function markdown(body: string, style = 'code') {
  const md = new MarkdownIt({ html: false }).use(anchor, {
    slugify: (s: string) => s.trim().replace(/[^\p{L}\p{N}_-]+/gu, '-') || 'section',
  })
  const issues: string[] = []
  enhance(md, style, issues)
  const env = {}
  const tokens = md.parse(body, env)
  const headings: { text: string; depth: number; slug: string }[] = []
  const blocks = new Map<number, string>()
  for (const [i, t] of tokens.entries()) {
    if (t.type === 'heading_open')
      headings.push({
        text: readable(tokens[i + 1].content),
        depth: Number(t.tag[1]),
        slug: t.attrGet('id')!,
      })
    if (t.type === 'fence') {
      const lang = t.info.trim().split(/\s/)[0]
      blocks.set(
        i,
        await codeToHtml(t.content, {
          theme: syntaxTheme,
          lang: Object.hasOwn(bundledLanguages, lang) ? lang : 'text',
        }),
      )
    }
  }
  md.renderer.rules.fence = (_, i) => blocks.get(i)!
  return { issues, headings, html: md.renderer.render(tokens, md.options, env) }
}
