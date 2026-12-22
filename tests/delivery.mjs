// Delivery recovery checks for the modular web build (run: npm run test:recovery).
//
// Uses real Vite builds for the next-deployment scenarios instead of renaming
// hashes in text. Scenarios:
//  1. Entry script failures: stale-HTML 404 (guarded reload), same-version 404
//     and 503 (in-place Retry), timeout (in-place Retry), partial initialization
//     (explicit full-page Reload only), successful recovery.
//  2. Transient Arena 503: in-place Retry, no reload, no loop; persistent
//     failure keeps Retry in place.
//  3. Actual successive build deploy A -> B: stale Arena chunk 404, one guarded
//     reload into B, save preserved, B match ready.
//  4. Replay transient failure: local Retry, no whole-app error, save preserved.
//  5. Replay deploy transition: stale Replay 404 -> guarded reload, save kept.
//  6. Rollback to snapshot A and mid-match reload save integrity.
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { extname, join, normalize, resolve, sep } from 'node:path'
import assert from 'node:assert/strict'

const site = 'site'
const playDir = join(site, 'play')
if (!existsSync(join(playDir, 'index.html'))) {
  console.error('Missing site/play/index.html - run: npm run build:site-play')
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

const repo = process.cwd()
const viteBin = join(repo, 'node_modules', 'vite', 'bin', 'vite.js')
assert.ok(existsSync(viteBin), `Vite CLI not found at ${viteBin}`)

function makeTempBuild(pointSeconds, name) {
  const temp = mkdtempSync(join(tmpdir(), `breakout-${name}-`))
  for (const entry of [
    'index.html',
    'vite.config.ts',
    'tsconfig.json',
    'tsconfig.test.json',
    'package.json',
    'src',
    'public',
    '.env.alpha',
    '.env.mirror',
    '.env.standalone',
  ]) {
    const from = join(repo, entry)
    if (existsSync(from)) cpSync(from, join(temp, entry), { recursive: true })
  }
  symlinkSync(join(repo, 'node_modules'), join(temp, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
  const content = join(temp, 'src', 'sim', 'content.ts')
  const before = readFileSync(content, 'utf8')
  const after = before.replace('export const POINT_SECONDS = 75', `export const POINT_SECONDS = ${pointSeconds}`)
  assert.notEqual(after, before, 'POINT_SECONDS pattern missing in temp source')
  writeFileSync(content, after)
  const built = spawnSync(
    process.execPath,
    [viteBin, 'build', '--mode', 'web', '--outDir', 'dist-web'],
    { cwd: temp, encoding: 'utf8' },
  )
  if (built.status !== 0) {
    throw new Error(`temp build failed (${pointSeconds}s):\n${built.stdout}\n${built.stderr}`)
  }
  return {
    root: join(temp, 'dist-web'),
    dispose() {
      try {
        unlinkSync(join(temp, 'node_modules'))
      } catch {
        /* junction may already be gone */
      }
      rmSync(temp, { recursive: true, force: true })
    },
  }
}

function readVersion(root) {
  return JSON.parse(readFileSync(join(root, 'version.json'), 'utf8'))
}

function assertBuildMeta(root, label) {
  const html = readFileSync(join(root, 'index.html'), 'utf8')
  const version = readVersion(root)
  assert.match(version.build, /^[a-f0-9]{12}$/, `${label}: invalid build id`)
  assert.ok(html.includes(`<meta name="pb-build" content="${version.build}" />`), `${label}: shell missing matching pb-build meta`)
}

const buildB = makeTempBuild(70, 'next')
const buildFast = makeTempBuild(1, 'fast')
assertBuildMeta(playDir, 'build A')
assertBuildMeta(buildB.root, 'build B')
assertBuildMeta(buildFast.root, 'fast build')
assert.notEqual(readVersion(playDir).build, readVersion(buildB.root).build, 'successive builds must differ')
const entryA = readdirSync(join(playDir, 'assets')).find((n) => /^index-.*\.js$/.test(n))
const entryB = readdirSync(join(buildB.root, 'assets')).find((n) => /^index-.*\.js$/.test(n))
const arenaA = readdirSync(join(playDir, 'assets')).find((n) => /^Arena-.*\.js$/.test(n))
const arenaB = readdirSync(join(buildB.root, 'assets')).find((n) => /^Arena-.*\.js$/.test(n))
const replayA = readdirSync(join(buildFast.root, 'assets')).find((n) => /^Replay-.*\.js$/.test(n))
const replayB = readdirSync(join(buildB.root, 'assets')).find((n) => /^Replay-.*\.js$/.test(n))
assert.ok(entryA && entryB && entryA !== entryB, 'actual builds must change the entry hash')
assert.ok(arenaA && arenaB && arenaA !== arenaB, 'actual builds must change the Arena hash')
assert.ok(replayA && replayB && replayA !== replayB, 'actual builds must change the Replay hash')

const state = {
  root: playDir,
  failArena: false,
  failReplay: false,
  failEntry504: false,
  staleEntryHtml: false,
  staleHtmlDir: playDir,
  log: [],
  pulses: [],
}
const log = (status, path) => state.log.push({ status, path })

const server = createServer((req, res) => {
  if (req.method === 'POST' && (req.url || '').split('?')[0] === '/api/pulse') {
    let raw = ''
    req.on('data', (chunk) => (raw += chunk))
    req.on('end', () => {
      try {
        state.pulses.push(JSON.parse(raw))
      } catch {
        state.pulses.push(null)
      }
      res.writeHead(202, { 'content-type': 'application/json' })
      res.end('{"ok":true,"stored":true}')
    })
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405)
    res.end()
    return
  }
  const pathname = decodeURIComponent((req.url || '/').split('?')[0])
  if (state.failEntry504 && /\/play\/assets\/index-.*\.js$/.test(pathname)) {
    log(503, pathname)
    res.writeHead(503, { 'cache-control': 'no-store', 'content-type': 'text/plain' })
    res.end('simulated entry outage')
    return
  }
  if (state.failArena && /\/play\/assets\/(?:Arena|three\.module|Marker)-/.test(pathname)) {
    log(503, pathname)
    res.writeHead(503, { 'cache-control': 'no-store', 'content-type': 'text/plain' })
    res.end('simulated outage')
    return
  }
  if (state.failReplay && /\/play\/assets\/Replay-/.test(pathname)) {
    log(503, pathname)
    res.writeHead(503, { 'cache-control': 'no-store', 'content-type': 'text/plain' })
    res.end('simulated replay outage')
    return
  }
  let file
  let base
  if (pathname.startsWith('/play/')) {
    let root = state.root
    if (pathname === '/play/' && state.staleEntryHtml) {
      root = state.staleHtmlDir
      // Simulate a real deploy: the first stale HTML request is followed by the
      // new deployment on reload.
      state.staleEntryHtml = false
    }
    base = root
    const rel = pathname.slice('/play/'.length)
    file = normalize(join(root, rel === '' || rel.endsWith('/') ? rel + 'index.html' : rel))
  } else {
    base = site
    file = normalize(join(site, pathname.replace(/^\/+/, '') || 'index.html'))
  }
  if (!file.startsWith(normalize(base) + sep) && file !== normalize(base)) {
    res.writeHead(403)
    res.end()
    return
  }
  if (!existsSync(file) || !statSync(file).isFile()) {
    log(404, pathname)
    res.writeHead(404, { 'content-type': 'text/plain' })
    res.end('not found')
    return
  }
  const body = readFileSync(file)
  const ext = extname(file)
  const html = ext === '.html'
  const json = ext === '.json'
  log(200, pathname)
  res.writeHead(200, {
    'content-type': types[ext] || 'application/octet-stream',
    'cache-control':
      html || json || pathname.endsWith('/version.json')
        ? 'public, max-age=0, must-revalidate'
        : 'public, max-age=31536000, immutable',
  })
  res.end(req.method === 'HEAD' ? undefined : body)
})

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })

async function openMenu(page, url = origin + '/play/') {
  await page.goto(url)
  await page.waitForSelector('.front', { timeout: 30000 })
  const look = page.getByRole('button', { name: 'Look around', exact: true })
  if ((await look.count()) > 0) {
    await look.first().click()
    await page.waitForTimeout(100)
  }
}

async function enterMatch(page) {
  await page.getByRole('button', { name: 'Quick Match', exact: true }).click()
  const start = page.getByRole('button', { name: 'Start match', exact: true })
  await start.waitFor({ state: 'visible', timeout: 30000 })
  await start.click()
  await page.waitForSelector('canvas[data-phase=ready]', { timeout: 40000 })
}

async function playFastToFinal(page) {
  await openMenu(page)
  await page.getByRole('button', { name: 'Quick Match', exact: true }).click()
  await page.getByRole('button', { name: 'Start match', exact: true }).waitFor({ state: 'visible', timeout: 30000 })
  await page.getByRole('button', { name: 'Start match', exact: true }).click()
  await page.waitForSelector('canvas[data-phase=live]', { timeout: 30000 })
  const deadline = Date.now() + 45000
  while (Date.now() < deadline) {
    if (await page.getByRole('button', { name: 'Play again', exact: true }).count()) {
      const waitUntil = Date.now() + 5000
      while (Date.now() < waitUntil) {
        const raw = await page.evaluate(() => localStorage.getItem('breakout.circuit.v1'))
        try {
          const save = JSON.parse(raw || '')
          if (save.name === 'Deploy Test' && save.games === 8) return raw
        } catch {
          /* save not written yet */
        }
        await page.waitForTimeout(100)
      }
      throw new Error('final result did not persist the completed match save')
    }
    const next = page.getByRole('button', { name: 'Next point', exact: true })
    if (await next.count()) {
      try {
        await next.click({ timeout: 1500 })
      } catch {
        /* overlay changed between count and click */
      }
    }
    await page.waitForTimeout(250)
  }
  throw new Error('fast build did not reach final result screen')
}

const pageErrors = []
function watchPage(page) {
  page.on('pageerror', (error) => pageErrors.push(String(error)))
  return page
}

function navigationCount(page) {
  let count = 0
  page.on('load', () => count++)
  return () => count
}

async function waitForPulse(kind, count = 1, timeout = 5000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    if (state.pulses.filter((p) => p?.kind === kind).length >= count) return
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`pulse ${kind} not observed ${count}x; saw ${JSON.stringify(state.pulses)}`)
}

let progressedSave = ''
function saveMatchesProgress(raw) {
  try {
    const save = JSON.parse(raw || '')
    return save.name === 'Deploy Test' && save.xp?.[0] === 123 && save.games === 7 && save.wins === 5
  } catch {
    return false
  }
}

async function seedProgress(context) {
  await context.addInitScript((raw) => {
    try {
      if (!localStorage.getItem('breakout.circuit.v1')) localStorage.setItem('breakout.circuit.v1', raw)
    } catch {
      /* storage blocked */
    }
  }, progressedSave)
}

try {
  // Capture a real save shape, then modify only fields accepted by readSave.
  {
    const ctx = await browser.newContext()
    const page = watchPage(await ctx.newPage())
    await openMenu(page)
    await page.waitForFunction(() => Boolean(localStorage.getItem('breakout.circuit.v1')))
    const raw = await page.evaluate(() => JSON.parse(localStorage.getItem('breakout.circuit.v1')))
    raw.name = 'Deploy Test'
    raw.xp[0] = 123
    raw.games = 7
    raw.wins = 5
    progressedSave = JSON.stringify(raw)
    await ctx.close()
  }

  // 1a. Entry 503 -> shell recovery UI; Retry in place; persistent failure does
  // not reload-loop.
  {
    state.root = playDir
    state.failEntry504 = true
    state.log.length = 0
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = watchPage(await ctx.newPage())
    const loads = navigationCount(page)
    await page.goto(origin + '/play/', { waitUntil: 'load' })
    const retry = page.getByRole('button', { name: 'Retry', exact: true })
    await retry.waitFor({ state: 'visible', timeout: 10000 })
    assert.match(await page.locator('#root').innerText(), /could not load/i)
    assert.equal(await page.locator('.front').count(), 0)
    assert.equal(loads(), 1, '503 must not auto-reload an unchanged build')
    assert.equal(await page.evaluate(() => sessionStorage.getItem('breakout.chunk-reload.v1')), null)
    await retry.click()
    await page.waitForTimeout(400)
    await retry.waitFor({ state: 'visible', timeout: 10000 })
    assert.equal(loads(), 1, 'persistent 503 must stay in place and offer Retry')
    state.failEntry504 = false
    await retry.click()
    await page.waitForSelector('.front', { timeout: 20000 })
    assert.equal(loads(), 1, 'in-place entry Retry must recover without a reload')
    await ctx.close()
    console.log('entry 503: shell recovery, persistent failure stays local, in-place Retry recovers')
  }

  // 1b. Entry 404 with same version -> shell recovery; Retry recovers.
  {
    state.root = playDir
    state.log.length = 0
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = watchPage(await ctx.newPage())
    const loads = navigationCount(page)
    let fail = true
    await page.route(/\/play\/assets\/index-.*\.js$/, (route) =>
      fail ? route.fulfill({ status: 404, body: 'missing' }) : route.continue(),
    )
    await page.goto(origin + '/play/', { waitUntil: 'load' })
    await page.getByRole('button', { name: 'Retry', exact: true }).waitFor({ state: 'visible', timeout: 10000 })
    assert.equal(loads(), 1)
    fail = false
    await page.unroute(/\/play\/assets\/index-.*\.js$/)
    await page.getByRole('button', { name: 'Retry', exact: true }).click()
    await page.waitForSelector('.front', { timeout: 20000 })
    assert.equal(loads(), 1, 'same-version 404 retry recovers in place')
    await ctx.close()
    console.log('entry 404: shell recovery, in-place Retry recovers')
  }

  // 1c. Stale HTML entry 404 during an actual deploy A -> B -> guarded reload.
  {
    state.root = buildB.root
    state.staleHtmlDir = playDir
    state.staleEntryHtml = true
    state.log.length = 0
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = watchPage(await ctx.newPage())
    const loads = navigationCount(page)
    await page.goto(origin + '/play/', { waitUntil: 'load' })
    await page.waitForFunction(
      (entry) =>
        [...document.scripts].some((s) => s.src.includes(entry)) && Boolean(document.querySelector('.front')),
      entryB,
      { timeout: 30000 },
    )
    assert.equal(loads(), 2, 'stale entry HTML should reload exactly once into B')
    assert.ok(state.log.some((r) => r.status === 404 && r.path === `/play/assets/${entryA}`))
    assert.ok(state.log.some((r) => r.status === 200 && r.path === `/play/assets/${entryB}`))
    const guard = await page.evaluate(() => Number(sessionStorage.getItem('breakout.chunk-reload.v1')))
    assert.ok(Number.isFinite(guard) && guard > 0)
    await page.waitForTimeout(1500)
    assert.equal(loads(), 2, 'entry deploy reload must not loop')
    await ctx.close()
    console.log('entry 404 stale deploy: one guarded reload into new build')
  }

  // 1d. Entry timeout -> shell recovery via timeout override; in-place Retry.
  {
    state.root = playDir
    state.log.length = 0
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = watchPage(await ctx.newPage())
    await page.addInitScript(() => {
      window.__PB_BOOT_TIMEOUT_MS__ = 300
    })
    const navigations = []
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) navigations.push(frame.url())
    })
    let first = true
    await page.route(/\/play\/assets\/index-.*\.js$/, async (route) => {
      if (!first) return route.continue()
      first = false
      await new Promise((resolve) => setTimeout(resolve, 800))
      try {
        await route.abort()
      } catch {
        /* request was already superseded */
      }
    })
    await page.goto(origin + '/play/', { waitUntil: 'commit' })
    const retry = page.getByRole('button', { name: 'Retry', exact: true })
    await retry.waitFor({ state: 'visible', timeout: 10000 })
    assert.match(await page.locator('#root').innerText(), /taking too long/i)
    const before = navigations.length
    await retry.click()
    await page.waitForSelector('.front', { timeout: 20000 })
    assert.equal(navigations.length, before, 'timeout Retry must recover without page navigation')
    await page.waitForFunction(() => document.getElementById('root')?.dataset.boot === 'ready')
    await ctx.close()
    console.log('entry timeout: shell recovery and in-place Retry recover')
  }

  // 1e. Partial initialization: entry code started but never reached BootReady.
  // In-place Retry is unsafe; only an explicit full-page Reload is offered and
  // must recover once with save preserved.
  {
    state.root = playDir
    state.log.length = 0
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    await seedProgress(ctx)
    const page = watchPage(await ctx.newPage())
    await page.addInitScript(() => {
      window.__PB_BOOT_TIMEOUT_MS__ = 300
    })
    const loads = navigationCount(page)
    let partial = true
    await page.route(/\/play\/assets\/index-.*\.js(\?.*)?$/, async (route) => {
      if (!partial) return route.continue()
      partial = false
      await route.fulfill({
        status: 200,
        contentType: 'text/javascript',
        body: 'window.__PB_APP_BOOTED__ = true;',
      })
    })
    await page.goto(origin + '/play/', { waitUntil: 'load' })
    await page.locator('#pb-boot-reload').waitFor({ state: 'visible', timeout: 10000 })
    assert.equal(await page.getByRole('button', { name: 'Retry', exact: true }).count(), 0, 'partial init must not offer in-place Retry')
    assert.match(await page.locator('#root').innerText(), /did not finish starting.*reload/i)
    assert.ok(saveMatchesProgress(await page.evaluate(() => localStorage.getItem('breakout.circuit.v1'))))
    const beforeReload = loads()
    await page.locator('#pb-boot-reload').click()
    await page.waitForSelector('.front', { timeout: 20000 })
    assert.equal(loads(), beforeReload + 1, 'partial init recovery must perform exactly one full reload')
    await page.waitForTimeout(1000)
    assert.equal(loads(), beforeReload + 1, 'partial init reload must not loop')
    assert.equal(await page.locator('.front').count(), 1)
    assert.ok(saveMatchesProgress(await page.evaluate(() => localStorage.getItem('breakout.circuit.v1'))))
    await page.waitForFunction(() => document.getElementById('root')?.dataset.boot === 'ready')
    await ctx.close()
    console.log('partial initialization: explicit full-page Reload recovers once, save preserved')
  }

  // 2. Transient Arena 503 -> Retry in place (no auto reload, no loop).
  {
    state.root = playDir
    state.failArena = true
    state.log.length = 0
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = watchPage(await ctx.newPage())
    const loads = navigationCount(page)
    await openMenu(page)
    await page.getByRole('button', { name: 'Quick Match', exact: true }).click()
    const start = page.getByRole('button', { name: 'Start match', exact: true })
    await start.waitFor({ state: 'visible' })
    await start.click()
    const retry = page.getByRole('button', { name: 'Retry', exact: true })
    await retry.waitFor({ state: 'visible', timeout: 20000 })
    assert.match(await page.locator('.loading').innerText(), /Could not load the field/i)
    assert.equal(loads(), 1, 'transient chunk 503 must not reload the page')
    assert.equal(await page.evaluate(() => sessionStorage.getItem('breakout.chunk-reload.v1')), null)
    assert.ok(state.log.some((r) => r.status === 503 && /\/play\/assets\/Arena-/.test(r.path)))
    // Persistent failure keeps Retry in place.
    await retry.click()
    await retry.waitFor({ state: 'visible', timeout: 20000 })
    assert.equal(loads(), 1)
    state.failArena = false
    await retry.click()
    await page.waitForSelector('canvas[data-phase=ready]', { timeout: 40000 })
    assert.equal(loads(), 1, 'arena Retry must recover in place')
    await ctx.close()
    console.log('transient Arena 503: in-place Retry, persistent failure local, recovery passes')
  }

  // 3. Actual successive build deploy: A open tab -> B removes old Arena chunk.
  {
    state.root = playDir
    state.failArena = false
    state.log.length = 0
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    await seedProgress(ctx)
    const page = watchPage(await ctx.newPage())
    const loads = navigationCount(page)
    await openMenu(page)
    const oldEntry = await page.evaluate(
      () => [...document.scripts].map((s) => s.src).find((u) => /index-[^/]+\.js$/.test(u)) ?? '',
    )
    assert.ok(oldEntry.includes(entryA), `unexpected initial entry: ${oldEntry}`)
    state.root = buildB.root
    const reloaded = page.waitForEvent('load', { timeout: 20000 })
    await page.getByRole('button', { name: 'Quick Match', exact: true }).click()
    await reloaded
    await page.waitForSelector('.front', { timeout: 30000 })
    const look = page.getByRole('button', { name: 'Look around', exact: true })
    if (await look.count()) {
      await look.first().click()
      await page.waitForTimeout(100)
    }
    const newEntry = await page.evaluate(
      () => [...document.scripts].map((s) => s.src).find((u) => /index-[^/]+\.js$/.test(u)) ?? '',
    )
    assert.ok(newEntry.includes(entryB), `expected entry B, got ${newEntry}`)
    assert.equal(loads(), 2, 'A -> B transition should reload exactly once')
    assert.ok(state.log.some((r) => r.status === 404 && r.path === `/play/assets/${arenaA}`))
    assert.ok(state.log.every((r) => r.status !== 503), 'version transition must not need an outage')
    const guard = await page.evaluate(() => Number(sessionStorage.getItem('breakout.chunk-reload.v1')))
    assert.ok(Number.isFinite(guard) && guard > 0)
    assert.ok(saveMatchesProgress(await page.evaluate(() => localStorage.getItem('breakout.circuit.v1'))))
    await page.waitForTimeout(1500)
    assert.equal(loads(), 2, 'A -> B reload must not loop')
    await enterMatch(page)
    assert.ok(state.log.some((r) => r.status === 200 && r.path === `/play/assets/${arenaB}`))
    assert.ok(saveMatchesProgress(await page.evaluate(() => localStorage.getItem('breakout.circuit.v1'))))
    await ctx.close()
    console.log('actual A -> B deploy: stale Arena 404 -> one reload -> B match ready, save preserved')
  }

  // 4. Replay transient failure on a real fast build: local Retry, no reload,
  // save preserved.
  {
    state.root = buildFast.root
    state.failReplay = true
    state.log.length = 0
    state.pulses.length = 0
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    await seedProgress(ctx)
    const page = watchPage(await ctx.newPage())
    const loads = navigationCount(page)
    const completedSave = await playFastToFinal(page)
    assert.equal(loads(), 1)
    await waitForPulse('match_start')
    await waitForPulse('match_end')
    assert.equal(state.pulses.filter((p) => p?.kind === 'match_start').length, 1)
    assert.equal(state.pulses.filter((p) => p?.kind === 'match_end').length, 1)
    await page.getByRole('button', { name: 'Replay point', exact: true }).click()
    const retry = page.getByRole('button', { name: 'Retry', exact: true })
    await retry.waitFor({ state: 'visible', timeout: 20000 })
    assert.match(await page.locator('.loading').innerText(), /Could not load the replay/i)
    assert.equal(loads(), 1, 'transient Replay 503 must not reload')
    assert.equal(await page.evaluate(() => sessionStorage.getItem('breakout.chunk-reload.v1')), null)
    state.failReplay = false
    await retry.click()
    await page.waitForSelector('.replay-console', { timeout: 20000 })
    assert.equal(await page.evaluate(() => localStorage.getItem('breakout.circuit.v1')), completedSave)
    assert.equal(loads(), 1)
    await page.getByRole('button', { name: 'Close replay', exact: true }).click()
    await page.getByRole('button', { name: 'Play again', exact: true }).waitFor({ state: 'visible' })
    await ctx.close()
    console.log('transient Replay 503: local Retry recovers, no reload, save preserved')
  }

  // 5. Replay stale deploy: fast build A at result screen -> switch to build B;
  // old Replay chunk 404 -> guarded reload, completed save preserved.
  {
    state.root = buildFast.root
    state.failReplay = false
    state.log.length = 0
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    await seedProgress(ctx)
    const page = watchPage(await ctx.newPage())
    const loads = navigationCount(page)
    const completedSave = await playFastToFinal(page)
    state.root = buildB.root
    const reloaded = page.waitForEvent('load', { timeout: 20000 })
    await page.getByRole('button', { name: 'Replay point', exact: true }).click()
    await reloaded
    await page.waitForSelector('.front', { timeout: 30000 })
    assert.equal(loads(), 2, 'Replay stale deploy should reload exactly once')
    assert.ok(state.log.some((r) => r.status === 404 && r.path === `/play/assets/${replayA}`))
    assert.equal(await page.evaluate(() => localStorage.getItem('breakout.circuit.v1')), completedSave)
    const guard = await page.evaluate(() => Number(sessionStorage.getItem('breakout.chunk-reload.v1')))
    assert.ok(Number.isFinite(guard) && guard > 0)
    await page.waitForTimeout(1200)
    assert.equal(loads(), 2)
    await ctx.close()
    console.log('Replay stale deploy: one guarded reload into B, completed save preserved')
  }

  // 6a. Rollback B -> A serves old HTML + assets and starts a match with save.
  {
    state.root = playDir
    state.log.length = 0
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    await seedProgress(ctx)
    const page = watchPage(await ctx.newPage())
    await openMenu(page)
    await enterMatch(page)
    assert.ok(state.log.some((r) => r.status === 200 && r.path === `/play/assets/${arenaA}`))
    assert.ok(saveMatchesProgress(await page.evaluate(() => localStorage.getItem('breakout.circuit.v1'))))
    await ctx.close()
    console.log('rollback: snapshot A loads and starts a match, save preserved')
  }

  // 6b. Mid-match reload: save unchanged, unfinished match discarded, menu returns.
  {
    state.root = playDir
    state.log.length = 0
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    await seedProgress(ctx)
    const page = watchPage(await ctx.newPage())
    await openMenu(page)
    const before = await page.evaluate(() => localStorage.getItem('breakout.circuit.v1'))
    await enterMatch(page)
    await page.reload({ waitUntil: 'load' })
    await page.waitForSelector('.front', { timeout: 30000 })
    assert.equal(await page.evaluate(() => localStorage.getItem('breakout.circuit.v1')), before)
    await ctx.close()
    console.log('mid-match reload: save unchanged, menu returns')
  }

  // 7. L5 backstop: the public entry bundle must not contain alpha-only copy.
  {
    const entry = readFileSync(join(playDir, 'assets', entryA), 'utf8')
    assert.ok(!entry.includes('alpha Discord'), 'public bundle must not expose alpha Discord recovery copy')
    console.log('surface copy: public entry bundle has no alpha Discord string')
  }

  assert.deepEqual(pageErrors, [], `uncaught page errors: ${pageErrors.join('\n')}`)
  console.log(
    JSON.stringify({
      ok: true,
      scenarios: 11,
      versions: { a: readVersion(playDir).build, b: readVersion(buildB.root).build },
    }),
  )
} finally {
  await browser.close()
  await new Promise((resolve) => server.close(resolve))
  buildB.dispose()
  buildFast.dispose()
}
