// Browser checks for public pulse semantics (run: npm run test:pulse).
// Requires built site/play and standalone dist/index.html (run test:delivery).
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, sep } from 'node:path'
import assert from 'node:assert/strict'

const site = 'site'
const playDir = join(site, 'play')
if (!existsSync(join(playDir, 'index.html'))) {
  console.error('Missing site/play/index.html - run: npm run build:site-play')
  process.exit(1)
}
const standalone = join('dist', 'index.html')
if (!existsSync(standalone)) {
  console.error('Missing dist/index.html - run: npm run build')
  process.exit(1)
}
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
}
let pulseMode = 'stored'
const pulses = []

const server = createServer((req, res) => {
  if (req.method === 'POST' && (req.url || '').split('?')[0] === '/api/pulse') {
    let raw = ''
    req.on('data', (chunk) => (raw += chunk))
    req.on('end', () => {
      let body = null
      try {
        body = JSON.parse(raw)
      } catch {
        /* recorded as null */
      }
      pulses.push(body)
      if (pulseMode === 'unavailable') {
        res.writeHead(503, { 'content-type': 'text/plain' })
        res.end('unavailable')
        return
      }
      if (pulseMode === 'rejected') {
        res.writeHead(400, { 'content-type': 'application/json' })
        res.end('{"error":"invalid payload"}')
        return
      }
      res.writeHead(202, { 'content-type': 'application/json' })
      res.end(pulseMode === 'not-stored' ? '{"ok":true,"stored":false}' : '{"ok":true,"stored":true}')
    })
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405)
    res.end()
    return
  }
  const pathname = decodeURIComponent((req.url || '/').split('?')[0])
  let file
  let base
  if (pathname === '/standalone.html') {
    file = normalize(standalone)
    base = normalize('dist')
  } else if (pathname.startsWith('/play/')) {
    base = normalize(playDir)
    const rel = pathname.slice('/play/'.length)
    file = normalize(join(playDir, rel === '' || rel.endsWith('/') ? rel + 'index.html' : rel))
  } else {
    base = normalize(site)
    file = normalize(join(site, pathname.replace(/^\/+/, '') || 'index.html'))
  }
  if ((!file.startsWith(base + sep) && file !== base) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain' })
    res.end('not found')
    return
  }
  res.writeHead(200, {
    'content-type': types[extname(file)] || 'application/octet-stream',
    'cache-control': extname(file) === '.html' ? 'public, max-age=0, must-revalidate' : 'public, max-age=31536000, immutable',
  })
  res.end(req.method === 'HEAD' ? undefined : readFileSync(file))
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const origin = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })

async function openMenu(page, url = origin + '/play/') {
  await page.goto(url)
  await page.waitForSelector('.front', { timeout: 30000 })
  const look = page.getByRole('button', { name: 'Look around', exact: true })
  if (await look.count()) {
    await look.first().click()
    await page.waitForTimeout(100)
  }
}

async function waitPulse(predicate, timeout = 8000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    if (pulses.some(predicate)) return
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`pulse not observed; saw ${JSON.stringify(pulses)}`)
}

try {
  // 1. Returning semantics: a failed visit does not set seen; next accepted
  // visit is still returning:false; the one after is returning:true.
  {
    pulses.length = 0
    pulseMode = 'unavailable'
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const page = await ctx.newPage()
    await openMenu(page)
    await page.waitForTimeout(500)
    assert.ok(pulses.some((p) => p?.kind === 'visit'), 'failed visit beacon was not attempted')
    assert.equal(await page.evaluate(() => localStorage.getItem('breakout.seen.v1')), null)
    pulseMode = 'stored'
    pulses.length = 0
    await page.reload()
    await page.waitForSelector('.front', { timeout: 30000 })
    await page.waitForFunction(() => localStorage.getItem('breakout.seen.v1') === '1')
    await page.waitForTimeout(150)
    const second = pulses.find((p) => p?.kind === 'visit')
    assert.ok(second, 'second load did not send a visit beacon')
    assert.equal(second.returning, false, 'first failed visit must not make the next load returning')
    pulses.length = 0
    await page.reload()
    await page.waitForSelector('.front', { timeout: 30000 })
    await page.waitForTimeout(250)
    const third = pulses.find((p) => p?.kind === 'visit')
    assert.ok(third, 'third load did not send a visit beacon')
    assert.equal(third.returning, true, 'stored prior visit should mark the next load returning')
    await ctx.close()
    console.log('returning semantics: unavailable visit stays first; stored visit marks returning')
  }

  // 2. HTTP 202 stored:false, rejected 400 and unavailable 503 visits never mark
  // returning; a later stored:true visit does, and subsequent visits carry true.
  {
    pulseMode = 'not-stored'
    pulses.length = 0
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const page = await ctx.newPage()
    await openMenu(page)
    await page.waitForTimeout(450)
    assert.equal(pulses.find((p) => p?.kind === 'visit')?.returning, false)
    assert.equal(await page.evaluate(() => localStorage.getItem('breakout.seen.v1')), null, 'stored:false must not mark returning')

    for (const mode of ['rejected', 'unavailable', 'not-stored']) {
      pulseMode = mode
      pulses.length = 0
      await page.reload()
      await page.waitForSelector('.front', { timeout: 30000 })
      await page.waitForTimeout(400)
      const visit = pulses.find((p) => p?.kind === 'visit')
      assert.ok(visit, `${mode}: visit not sent`)
      assert.equal(visit.returning, false, `${mode}: must remain first visit`)
      assert.equal(await page.evaluate(() => localStorage.getItem('breakout.seen.v1')), null, `${mode}: must not mark seen`)
    }

    pulseMode = 'stored'
    pulses.length = 0
    await page.reload()
    await page.waitForSelector('.front', { timeout: 30000 })
    await page.waitForFunction(() => localStorage.getItem('breakout.seen.v1') === '1')
    const storedVisit = pulses.find((p) => p?.kind === 'visit')
    assert.equal(storedVisit?.returning, false, 'first stored visit is still returning:false')
    pulses.length = 0
    await page.reload()
    await page.waitForSelector('.front', { timeout: 30000 })
    await page.waitForTimeout(300)
    assert.equal(pulses.find((p) => p?.kind === 'visit')?.returning, true, 'subsequent visit after stored visit is returning:true')
    await ctx.close()
    console.log('stored:false / rejected / unavailable: no marker; stored:true marks next visit returning')
  }

  // 3. If browser marker storage is unavailable, the marker cannot be set; the
  // next load remains returning:false without breaking the app.
  {
    pulseMode = 'stored'
    pulses.length = 0
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const page = await ctx.newPage()
    await page.addInitScript(() => {
      const original = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) {
        if (key === 'breakout.seen.v1') throw new DOMException('blocked', 'QuotaExceededError')
        return original.call(this, key, value)
      }
    })
    await openMenu(page)
    await page.waitForTimeout(500)
    assert.ok(pulses.some((p) => p?.kind === 'visit'))
    assert.equal(await page.evaluate(() => localStorage.getItem('breakout.seen.v1')), null)
    pulses.length = 0
    await page.reload()
    await page.waitForSelector('.front', { timeout: 30000 })
    await page.waitForTimeout(350)
    assert.equal(pulses.find((p) => p?.kind === 'visit')?.returning, false)
    assert.equal(await page.evaluate(() => localStorage.getItem('breakout.seen.v1')), null)
    await ctx.close()
    console.log('browser marker storage unavailable: no returning marker, app remains functional')
  }

  // 4. Do Not Track sends nothing.
  {
    pulses.length = 0
    pulseMode = 'stored'
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const page = await ctx.newPage()
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'doNotTrack', { get: () => '1', configurable: true })
    })
    await openMenu(page)
    await page.waitForTimeout(500)
    assert.equal(pulses.length, 0, 'DNT must suppress all pulse requests')
    assert.equal(await page.evaluate(() => localStorage.getItem('breakout.seen.v1')), null)
    await ctx.close()
    console.log('DNT: zero pulse requests')
  }

  // 5. Range, Practice and Watch never emit competitive match_start.
  {
    pulseMode = 'stored'
    // Shooting Range
    {
      pulses.length = 0
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
      const page = await ctx.newPage()
      await openMenu(page)
      await page.waitForTimeout(300)
      pulses.length = 0
      await page.getByRole('button', { name: /Shooting Range/i }).click()
      await page.waitForSelector('canvas[data-phase=live]', { timeout: 30000 })
      await page.waitForTimeout(700)
      assert.ok(!pulses.some((p) => p?.kind === 'match_start'), 'Range must not send match_start')
      await ctx.close()
    }
    // Practice
    {
      pulses.length = 0
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
      const page = await ctx.newPage()
      await openMenu(page)
      await page.getByRole('button', { name: 'Practice', exact: true }).click()
      await page.getByRole('button', { name: 'Start drill', exact: true }).click()
      await page.waitForSelector('canvas[data-phase=live]', { timeout: 30000 })
      await page.waitForTimeout(700)
      assert.ok(!pulses.some((p) => p?.kind === 'match_start'), 'Practice must not send match_start')
      await ctx.close()
    }
    // Spectate (Watch)
    {
      pulses.length = 0
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
      const page = await ctx.newPage()
      await openMenu(page)
      await page.getByRole('button', { name: 'Quick Match', exact: true }).click()
      await page.getByRole('button', { name: 'Spectate', exact: true }).click()
      await page.waitForSelector('canvas[data-phase=live]', { timeout: 30000 })
      await page.waitForTimeout(700)
      assert.ok(!pulses.some((p) => p?.kind === 'match_start'), 'Watch/Spectate must not send match_start')
      await ctx.close()
    }
    console.log('Range, Practice and Watch: no competitive match_start')
  }

  // 6. Competitive start is counted only when the match reaches live, not on
  // Play mount / countdown.
  {
    pulseMode = 'stored'
    pulses.length = 0
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const page = await ctx.newPage()
    await openMenu(page)
    pulses.length = 0
    await page.getByRole('button', { name: 'Quick Match', exact: true }).click()
    await page.getByRole('button', { name: 'Start match', exact: true }).click()
    await page.waitForSelector('canvas[data-phase=ready]', { timeout: 30000 })
    await page.waitForTimeout(300)
    assert.ok(!pulses.some((p) => p?.kind === 'match_start'), 'match_start must wait for live play, not Play mount')
    await page.waitForSelector('canvas[data-phase=live]', { timeout: 30000 })
    await waitPulse((p) => p?.kind === 'match_start')
    assert.equal(pulses.filter((p) => p?.kind === 'match_start').length, 1, 'exactly one match_start per competitive match')
    await ctx.close()
    console.log('competitive start: one match_start at live, none during countdown')
  }

  // 7. Standalone served over HTTP still disables the pulse (build flag, not
  // only the file:// protocol check).
  {
    pulses.length = 0
    pulseMode = 'stored'
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const page = await ctx.newPage()
    await page.goto(origin + '/standalone.html')
    await page.waitForSelector('.front', { timeout: 30000 })
    await page.waitForTimeout(700)
    assert.equal(pulses.length, 0, 'standalone over HTTP must not send /api/pulse')
    assert.equal(await page.evaluate(() => localStorage.getItem('breakout.seen.v1')), null)
    await ctx.close()
    console.log('standalone over HTTP: zero pulse requests')
  }

  console.log(JSON.stringify({ ok: true, checks: 7 }))
} finally {
  await browser.close()
  await new Promise((done) => server.close(done))
}
