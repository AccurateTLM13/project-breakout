import { isolatePointer } from './isolated-input.mjs'
import { checkCapture } from './alpha-capture.mjs'
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import assert from 'node:assert/strict'

// End-to-end check of the private-alpha build: consent gating, feedback and batched telemetry.
const dir = process.argv[2] || 'dist-alpha'
const file = `${dir}/index.html`
if (!existsSync(`${dir}/capture.html`)) {
  console.error(`Missing ${dir}/capture.html. Run: npm run build:alpha (harness ships in the alpha build only)`)
  process.exit(1)
}
if (!existsSync(file)) {
  console.error(`Missing ${file}. Run: npm run build:alpha`)
  process.exit(1)
}
const { buildId } = JSON.parse(readFileSync(join(dir, 'version.json'), 'utf8'))
assert.ok(typeof buildId === 'string' && buildId.length > 0, 'missing alpha build ID')
if (process.env.VITE_BUILD_ID) assert.equal(buildId, process.env.VITE_BUILD_ID)
const alphaEntry = readdirSync(`${dir}/assets`).find((name) => /^index-.*\.js$/.test(name))
const alphaShell = readFileSync(file, 'utf8')
if (!alphaEntry || !readFileSync(`${dir}/assets/${alphaEntry}`, 'utf8').includes('alpha Discord')) {
  console.error('Alpha build is missing alpha-surface recovery copy (or public bundle leaked it; see tests/delivery.mjs)')
  process.exit(1)
}
if (!/<meta name="robots" content="noindex, nofollow" \/>/.test(alphaShell)) {
  console.error('Alpha HTML must inject meta robots noindex, nofollow')
  process.exit(1)
}
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}
const requests = []
const server = createServer((req, res) => {
  if (req.method === 'POST' && (req.url === '/api/events' || req.url === '/api/feedback')) {
    let raw = ''
    req.on('data', (chunk) => (raw += chunk))
    req.on('end', () => {
      let body = null
      try {
        body = JSON.parse(raw)
      } catch {
        /* recorded as null */
      }
      requests.push({ url: req.url, body, contentType: req.headers['content-type'] })
      res.writeHead(req.url === '/api/feedback' ? 201 : 202, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ ok: true }))
    })
    return
  }
  // The alpha build is the modular web distribution: serve index.html plus
  // its content-hashed assets directory.
  const path = (req.url || '/').split('?')[0]
  const file = normalize(join(dir, path === '/' || path.endsWith('/') ? path + 'index.html' : path))
  if (!file.startsWith(normalize(dir)) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain' })
    res.end('not found')
    return
  }
  res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' })
  res.end(readFileSync(file))
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${server.address().port}`

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await isolatePointer(page)
const errors = []
page.setDefaultTimeout(20000)
page.on('pageerror', (error) => errors.push(String(error)))
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text().slice(0, 300))
})
const eventBatches = () => requests.filter((r) => r.url === '/api/events')
const allEvents = () => eventBatches().flatMap((r) => r.body?.events ?? [])

try {
  await page.goto(origin)
  await page.waitForSelector('.alpha-briefing')
  assert.match(await page.locator('.alpha-briefing').innerText(), /welcome to the test/i)

  assert.ok((await page.locator('.alpha-briefing').textContent()).includes(buildId.slice(0, 8)))
  assert.equal(requests.length, 0, 'request before consent')

  // Declining telemetry must not send anything.
  await page.getByRole('button', { name: 'Play without sharing' }).click()
  await page.waitForSelector('.alpha-briefing', { state: 'detached' })
  await page.waitForTimeout(400)
  assert.equal(requests.length, 0, 'declining telemetry sent a request')

  // Reload keeps the declined choice and does not ask again.
  await page.reload()
  await page.waitForSelector('.front')
  assert.equal(await page.locator('.alpha-briefing').count(), 0)
  assert.match(await page.locator('.version').innerText(), /0\.3\.0-private-alpha\.1/i)

  // Feedback works even when telemetry is declined.
  await page.getByTitle('Send feedback').click()
  await page.waitForSelector('.feedback-panel')
  await page.locator('.feedback-panel textarea').first().fill('Alpha smoke test report')
  await page.locator('.feedback-panel button[type="submit"]').click()
  await page.waitForFunction(() => /report received/i.test(document.body.innerText))
  assert.equal(requests.length, 1)
  assert.equal(requests[0].url, '/api/feedback')
  assert.equal(requests[0].body.message, 'Alpha smoke test report')
  assert.equal(requests[0].body.type, 'bug')
  assert.equal(requests[0].body.buildId, buildId)
  assert.ok(requests[0].body.diagnostics, 'feedback should include diagnostics')
  await page.getByRole('button', { name: 'Back to the game' }).click()

  // Granting consent sends consent + session_start, and gameplay events batch to /api/events.
  await page.evaluate(() => {
    localStorage.removeItem('breakout.alpha.consent.v1')
  })
  await page.reload()
  await page.waitForSelector('.alpha-briefing')
  await page.getByRole('button', { name: 'Share anonymous data' }).click()
  await page.waitForFunction(() => document.body.innerText.includes('QUICK MATCH'))
  await page.waitForTimeout(600)
  assert.ok(eventBatches().length >= 1, 'no telemetry batch after consent')
  const startEvents = allEvents().map((event) => event.name)
  assert.ok(startEvents.includes('consent'), 'missing consent event')
  assert.ok(startEvents.includes('session_start'), 'missing session_start event')
  assert.ok(eventBatches().every(r => r.body.buildId === buildId), 'wrong event build ID')
  const serialized = JSON.stringify(eventBatches())
  assert.ok(!/email/i.test(serialized), 'telemetry payload mentions email')
  assert.equal(eventBatches()[0].body.appVersion, '0.3.0-private-alpha.1')

  // Entering a match records match_start.
  await page.getByRole('button', { name: /Quick Match/i }).first().click()
  await page.waitForSelector('.setup-grid')
  await page.getByRole('button', { name: 'Start match' }).click()
  await page.waitForSelector('canvas[data-phase]')
  for (let i = 0; i < 40 && !allEvents().some((event) => event.name === 'match_start'); i++) {
    await page.waitForTimeout(250)
  }
  assert.ok(
    allEvents().some((event) => event.name === 'match_start'),
    `missing match_start (saw: ${allEvents().map((e) => e.name).join(',')})`,
  )

  assert.deepEqual(errors, [], `browser errors: ${errors.join('\n')}`)
  await page.close()
  const beforeCapture = requests.length
  await checkCapture(browser, origin)
  assert.equal(requests.length, beforeCapture, 'capture changed declined consent')
  console.log(
    JSON.stringify(
      {
        ok: true,
        buildId,
        events: [...new Set(allEvents().map((event) => event.name))],
        batches: eventBatches().length,
        feedback: requests.filter((r) => r.url === '/api/feedback').length,
      },
      null,
      2,
    ),
  )
} finally {
  await browser.close()
  server.close()
}
