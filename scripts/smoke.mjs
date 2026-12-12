import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({
    baseURL: process.env.TEST_URL || 'http://127.0.0.1:4321',
    colorScheme: 'light',
  })
  page.setDefaultTimeout(12000)
  page.setDefaultNavigationTimeout(45000)
  page.on('pageerror', (e) => console.log(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') console.log(e.text())
  })
  await mkdir('.cache', { recursive: true })
  for (const width of [1440, 375, 768, 1024]) {
    await page.setViewportSize({ width, height: 940 })
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.screenshot({ path: '.cache/' + width + '.jpg' })
  }
  await page.click('#theme')
  await page.reload()
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
  await page.screenshot({ path: '.cache/night.jpg' })
  await page.click('#lens')
  await page.fill('dialog input', '命令行指南')
  await page.locator('dialog a').first().waitFor()
  assert((await page.locator('dialog a').first().getAttribute('href')).includes('/posts/hello'))
  await page.keyboard.press('Escape')
  await page.goto('/posts/hello/')
  await page.locator('.toc a').first().click()
  await page.locator('.code button').first().click()
  await page.getByText('已复制', { exact: true }).waitFor()
  await page.goto('/categories/技术/')
  assert((await page.locator('.entry h2').count()) >= 1)
  await page.goto('/')
  await page.click('#lens')
  await page.fill('dialog input', '未公开草稿验证')
  await page.getByText('没有找到匹配的文章').waitFor()
  console.log('浏览器检查通过')
} finally {
  await browser.close()
}
