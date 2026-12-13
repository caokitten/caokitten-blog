import { z } from 'zod'
export const styles = ['code', 'academy', 'workshop', 'diary', 'essay', 'guide'] as const
export const styleSchema = z.enum(styles)
export function theme(style: string | undefined, category: string) {
  return (
    styleSchema.safeParse(style).data ??
    (category === '生活' ? 'diary' : category === '随笔' ? 'essay' : 'code')
  )
}
export function readable(value: string) {
  return value
    .replace(/:icon\[[\w/-]+\]/g, '')
    .replace(/^ *:::[ \t]*(?:[\w-]+)?[ \t]*/gm, '')
    .replace(/\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/gi, '')
    .trim()
}
export const imagePattern = /!\[([^\]\n]*)\]\(([^)\s]+)(?:\s+"([^"\n]*)")?\)/g
export function mapImages(body: string, resolve: (ref: string) => string) {
  let fence = ''
  return body
    .split('\n')
    .map((line) => {
      const code = line.match(/^ {0,3}(`{3,}|~{3,})/)
      if (code) {
        if (!fence) fence = code[1]
        else if (code[1].startsWith(fence)) fence = ''
        return line
      }
      if (fence) return line
      return line
        .split(/(`+[^`]*`+)/)
        .map((part, i) =>
          i % 2
            ? part
            : part.replace(
                imagePattern,
                (_, alt, ref, title) =>
                  '![' +
                  alt +
                  '](' +
                  resolve(ref) +
                  (title == null ? '' : ' "' + title + '"') +
                  ')',
              ),
        )
        .join('')
    })
    .join('\n')
}
