import { isolatePointer } from './isolated-input.mjs'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { mkdirSync, statSync, writeFileSync } from 'node:fs'

// Exercise a single offline file or a modular build served over loopback.
const file = process.argv[2] || 'dist/index.html'
const web = statSync(file).isDirectory()
const screens = web ? 'out/screens-web' : 'reports/screens'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const size = { width: 1280, height: 720 }
const page = await browser.newPage({ viewport: size, offline: !web })
await isolatePointer(page)
let server
let origin
const failures = []
const run = { chromium: browser.version(), viewport: size, errors: failures, results: [], file }
page.setDefaultTimeout(20000)
page.on('pageerror', (e) => failures.push(String(e)))
page.on('console', (m) => {
  if (m.type() === 'error') failures.push(m.text().slice(0, 400))
})
page.on('request', (r) => {
  if (r.url().startsWith('http') && new URL(r.url()).origin !== origin) failures.push('unexpected request: ' + r.url())
})
mkdirSync(screens, { recursive: true })
const click = (label) => page.getByRole('button', { name: label, exact: true }).first().click()
const key = (k) => page.keyboard.press(k)
const screenshot = async (name, delay = 220) => {
  await page.waitForTimeout(delay)
  await page.screenshot({ path: `${screens}/${name}.jpg`, quality: 90 })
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
  if (web) {
    server = await preview({
      configFile: false, build: { outDir: file }, preview: { host: '127.0.0.1', port: 0 },
    })
    origin = new URL(server.resolvedUrls.local[0]).origin
    await page.route(origin + '/api/pulse', route => route.fulfill({ json: { ok: true, stored: false } }))
  }
  await page.goto(origin ?? pathToFileURL(file).href)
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
  assert.equal(run.pointerLock, false, 'automated gameplay must leave the desktop cursor free')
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
  writeFileSync(web ? 'out/browser-web.json' : 'reports/browser.json', JSON.stringify(run, null, 2) + '\n')
  console.log(web ? 'Web tournament pass' : 'Offline interactive tournament pass', run.performance)
} catch (e) {
  console.error(failures, (await page.locator('body').innerText()).slice(0, 580))
  await screenshot('failure')
  throw e
} finally {
  await browser.close()
  await server?.close()
}
