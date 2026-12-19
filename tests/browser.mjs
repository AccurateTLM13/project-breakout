import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'

// Exercise the shipped entry page; never import or mutate in-game objects.
// A file target runs offline over file:// (standalone build). A directory
// target is served over http so the modular web build loads as in production.
const target = process.argv[2] || 'dist/index.html'
const web = existsSync(target) && statSync(target).isDirectory()
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.avif': 'image/avif',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
}
const server = web
  ? await new Promise((resolve) => {
      const s = createServer((req, res) => {
        let p = decodeURIComponent(new URL(req.url, 'http://local').pathname)
        if (p.endsWith('/')) p += 'index.html'
        const f = normalize(join(target, p))
        if (!f.startsWith(normalize(target)) || !existsSync(f) || statSync(f).isDirectory()) {
          res.writeHead(404)
          res.end()
          return
        }
        res.writeHead(200, { 'content-type': mime[extname(f)] || 'application/octet-stream' })
        res.end(readFileSync(f))
      })
      s.listen(0, '127.0.0.1', () => resolve(s))
    })
  : null
const url = server ? `http://127.0.0.1:${server.address().port}/` : pathToFileURL(target).href
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const size = { width: 1280, height: 720 }
const page = await browser.newPage({ viewport: size, offline: !web })
const failures = []
const run = { chromium: browser.version(), viewport: size, errors: failures, results: [], file: target }
page.setDefaultTimeout(20000)
page.on('pageerror', (e) => failures.push(String(e)))
page.on('console', (m) => {
  if (m.type() === 'error') failures.push(m.text().slice(0, 400))
})
page.on('request', (r) => {
  if (!r.url().startsWith('http')) return
  if (!web) failures.push('online request: ' + r.url())
  else if (!r.url().startsWith(url)) failures.push('external request: ' + r.url())
})
mkdirSync('reports/screens', { recursive: true })
const click = (label) => page.getByRole('button', { name: label, exact: true }).first().click()
const key = (k) => page.keyboard.press(k)
const screenshot = async (name, delay = 220) => {
  await page.waitForTimeout(delay)
  await page.screenshot({ path: `reports/screens/${name}.jpg`, quality: 90 })
}
const wait = (selector) => page.waitForSelector(selector)
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('breakout.circuit.v1')))
try {
  await page.addInitScript(() => {
    // Hold the match seed constant for a reproducible field, not a fixed result.
    const random = crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues = (arr) =>
      arr instanceof Uint32Array && arr.length === 1 ? arr.fill(8119) : random(arr)
  })
  await page.goto(url)
  await wait('.front')
  if (await page.getByRole('button', { name: 'Look around', exact: true }).count()) {
    await screenshot('welcome', 300)
    await click('Look around')
  }
  await screenshot('home', 850)
  await click('Daily Breakout')
  await wait('.setup-grid')
  assert.match(await page.locator('.interior').innerText(), /Daily Breakout|TODAY'S BEST|Today's best/i)
  await screenshot('daily', 350)
  await key('Escape')
  await wait('.front')
  await key('c')
  await wait('.key-table')
  await key('Escape')
  await click('My Team')
  await page.getByTitle('Edit callsign').click()
  await page.getByLabel('Callsign', { exact: true }).fill('Ace')
  await click('Save callsign')
  assert.equal((await save()).name, 'Ace')
  await click('Loadout')
  await wait('.kit-preview canvas')
  await click('Next Hopper')
  await click('Ice')
  await click('Equip')
  await key('Escape')
  await page.reload()
  await wait('.front')
  assert.deepEqual((await save()).gear, { marker: 0, hopper: 1, color: 1, hand: 1, fireMode: 'auto' })
  await click('Quick Match')
  await click('Flip layout')
  await click('Next Route to')
  await screenshot('setup')
  assert.ok(
    (await page.locator('.route-controls').innerText()).includes('Left can') ||
      (await page.locator('.route-controls').innerText()).includes('Right can'),
  )
  await key('Escape')
  await click('Tournament')
  await click('Plan match')
  await click('Start match')
  await wait('canvas[data-phase=ready]')
  await screenshot('countdown', 650)
  await key('p')
  await wait('.pause-options')
  await click('Controls')
  await wait('.key-table')
  await key('Escape')
  await click('Resume')
  await wait('canvas[data-phase=live]')
  run.pointerLock = await page.evaluate(() => !!document.pointerLockElement)
  await page.evaluate(() => {
    const canvas = document.querySelector('canvas'),
      gl = canvas.getContext('webgl2')
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const stats = (window.sample = {
      frames: [],
      width: canvas.width,
      height: canvas.height,
      renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'not exposed',
      calls: [],
      triangles: [],
    })
    let prev
    function measure(time) {
      if (!canvas.isConnected) return
      if (canvas.dataset.phase === 'live' && !document.querySelector('.overlay')) {
        if (prev) stats.frames.push(time - prev)
        prev = time
        stats.calls.push(+canvas.dataset.calls)
        stats.triangles.push(+canvas.dataset.triangles)
      } else prev = 0
      requestAnimationFrame(measure)
    }
    requestAnimationFrame(measure)
  })
  await key('f')
  await key('g')
  await page.keyboard.down('w')
  await page.mouse.down()
  await page.waitForTimeout(630)
  await page.mouse.up()
  await page.keyboard.up('w')
  await page.keyboard.down('q')
  await screenshot('point', 410)
  await page.keyboard.up('q')
  await key('r')
  await page.keyboard.down('Tab')
  await wait('.stat-overlay')
  await page.keyboard.up('Tab')
  for (let i = 0; i < 3; i++) {
    await page.waitForSelector('.result-body', { timeout: 240000 })
    const text = await page.locator('.result-body').innerText()
    run.results.push(text)
    console.log(text.split('\n').slice(0, 3).join(' '))
    if (await page.getByRole('button', { name: 'Standings', exact: true }).count()) break
    if (i === 0) await click('Next Next breakout')
    await click('Next point')
    await wait('canvas[data-phase=live]')
    await page.keyboard.down('j')
    await page.waitForTimeout(1150)
    await page.keyboard.up('j')
  }
  await screenshot('result', 420)
  const perf = await page.evaluate(() => window.sample)
  const ms = perf.frames.reduce((s, n) => s + n, 0)
  perf.frames.sort((a, b) => a - b)
  run.performance = {
    graphics: perf.renderer,
    drawArea: `${perf.width}x${perf.height}`,
    frames: perf.frames.length,
    wallMs: ms,
    meanFps: (perf.frames.length * 1000) / ms,
    p50FrameMs: perf.frames[perf.frames.length >> 1],
    p95FrameMs: perf.frames[Math.floor(0.95 * perf.frames.length)],
    peakDrawCalls: Math.max(...perf.calls),
    peakTriangles: Math.max(...perf.triangles),
  }
  const cdp = await page.context().newCDPSession(page)
  run.heap = await cdp.send('Runtime.getHeapUsage')
  assert.equal((await save()).results.length, 2)
  assert.ok((await save()).xp[0] > 100)
  assert.ok(run.results.length >= 2)
  assert.ok(perf.frames.length > 10)
  assert.ok(run.performance.peakDrawCalls <= 125, `peak draw calls ${run.performance.peakDrawCalls} over budget 125`)
  assert.ok(
    run.performance.peakTriangles <= 120000,
    `peak triangles ${run.performance.peakTriangles} over budget 120000`,
  )
  await click('Standings')
  await screenshot('standings', 420)
  await page.reload()
  await wait('.front')
  await click('Tournament')
  await wait('.league')
  assert.equal((await save()).games, 1)
  assert.match(await page.locator('.interior').innerText(), /QUALIFIER 2/i)
  run.resultsAfterRestart = (await save()).results
  assert.deepEqual(failures, [])
  writeFileSync(web ? 'reports/browser-web.json' : 'reports/browser.json', JSON.stringify(run, null, 2) + '\n')
  console.log(`Interactive tournament pass (${web ? 'web http' : 'standalone file'})`, run.performance)
} catch (e) {
  console.error(failures, (await page.locator('body').innerText()).slice(0, 580))
  await screenshot('failure')
  throw e
} finally {
  await browser.close()
  server?.close()
}
