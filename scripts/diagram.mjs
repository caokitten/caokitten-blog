import { chromium } from 'playwright-core'
import fs from 'node:fs'
import sharp from 'sharp'
import { resolve } from 'node:path'
const [src, out] = process.argv.slice(2)
if (!src?.endsWith('.mmd') || !out?.endsWith('.webp'))
  throw Error('node scripts/diagram.mjs input.mmd output.webp')
const browser = await chromium.launch({ channel: process.env.CK_BROWSER || 'chrome' })
try {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 2,
  })
  await page.route('**/*', (route) => route.abort())
  await page.addScriptTag({ path: resolve('node_modules/mermaid/dist/mermaid.min.js') })
  await page.evaluate(
    async (code) => {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'base',
        themeVariables: {
          primaryColor: '#edf5ff',
          primaryBorderColor: '#729bc3',
          primaryTextColor: '#293b50',
          lineColor: '#6389b2',
          fontFamily: 'Microsoft YaHei, sans-serif',
          fontSize: '22px',
        },
        flowchart: { htmlLabels: false, useMaxWidth: false, curve: 'basis' },
      })
      const { svg } = await mermaid.render('diagram', code)
      document.body.innerHTML = svg
    },
    fs.readFileSync(src, 'utf8'),
  )
  const png = await page.locator('svg').screenshot()
  await sharp(png)
    .resize(1480, 880, { fit: 'contain', background: '#fff' })
    .extend({ left: 60, right: 60, top: 60, bottom: 60, background: '#fff' })
    .webp({ quality: 94 })
    .toFile(out)
} finally {
  await browser.close()
}
