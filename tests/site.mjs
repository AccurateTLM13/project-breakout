import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync, mkdirSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import assert from 'node:assert/strict'

// Landing-page smoke test: rendering, responsive layout and the application form.
const root = process.argv[2] || 'site'
if (!existsSync(join(root, 'index.html'))) {
  console.error(`Missing ${root}/index.html`)
  process.exit(1)
}
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
}
const applications = []
mkdirSync('reports/site', { recursive: true })
const server = createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/api/apply') {
    let raw = ''
    req.on('data', (chunk) => (raw += chunk))
    req.on('end', () => {
      applications.push(JSON.parse(raw))
      res.writeHead(201, { 'content-type': 'application/json' })
      res.end('{"ok":true}')
    })
    return
  }
  const path = (req.url || '/').split('?')[0]
  const file = normalize(join(root, path === '/' ? 'index.html' : path))
  if (!file.startsWith(normalize(root))) {
    res.writeHead(403)
    res.end()
    return
  }
  try {
    const body = await readFile(file)
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' })
    res.end('not found')
  }
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${server.address().port}`

const browser = await chromium.launch()
const failures = []
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(20000)
  const external = []
  page.on('request', (request) => {
    const url = request.url()
    if (url.startsWith('http') && !url.startsWith(origin)) external.push(url)
  })
  page.on('pageerror', (error) => failures.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') failures.push(message.text().slice(0, 300))
  })
  await page.goto(origin)
  await page.evaluate(() => document.fonts.ready)
  assert.match(await page.locator('h1').innerText(), /real speedball/i)
  await page.screenshot({ path: 'reports/site/home.jpg', quality: 88 })
  assert.equal(await page.locator('img').count(), 6)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.ok(overflow <= 1, `desktop horizontal overflow: ${overflow}px`)

  await page.locator('#apply').scrollIntoViewIfNeeded()
  await page.waitForTimeout(250)
  await page.screenshot({ path: 'reports/site/alpha.jpg', quality: 88 })
  await page.locator('#apply-form button[type="submit"]').click()
  assert.match(await page.locator('#apply-status').innerText(), /name or callsign/i)

  await page.locator('input[name="name"]').fill('Test Player')
  await page.locator('input[name="email"]').fill('tester@example.com')
  await page.locator('select[name="paintball"]').selectOption('tournament')
  await page.locator('input[name="age"]').check()
  await page.locator('#apply-form button[type="submit"]').click()
  await page.waitForFunction(() => /application received/i.test(document.querySelector('#apply-status')?.textContent ?? ''))
  assert.equal(applications.length, 1)
  assert.equal(applications[0].name, 'Test Player')
  assert.equal(applications[0].email, 'tester@example.com')
  assert.equal(applications[0].age, true)
  assert.equal(applications[0].website, '')

  await page.goto(origin + '/?ref=paintball-discord')
  assert.equal(await page.locator('input[name="ref"]').inputValue(), 'paintball-discord')

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true })
  await mobile.goto(origin)
  const mobileOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.ok(mobileOverflow <= 1, `mobile horizontal overflow: ${mobileOverflow}px`)
  await mobile.screenshot({ path: 'reports/site/mobile.jpg', quality: 88, fullPage: false })
  await mobile.close()

  await page.goto(origin + '/privacy.html')
  assert.match(await page.locator('h1').innerText(), /privacy notice/i)
  await page.goto(origin + '/tester-agreement.html')
  assert.match(await page.locator('h1').innerText(), /tester agreement/i)
  await page.goto(origin + '/terms.html')
  assert.match(await page.locator('h1').innerText(), /terms of use/i)

  assert.deepEqual(external, [], `external requests: ${external.join(', ')}`)
  assert.deepEqual(failures, [], `browser errors: ${failures.join('\n')}`)
  console.log(JSON.stringify({ ok: true, applications: applications.length, external, pages: 4 }, null, 2))
} finally {
  await browser.close()
  server.close()
}
