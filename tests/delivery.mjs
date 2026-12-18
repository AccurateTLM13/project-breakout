// Delivery recovery checks for the modular web build (run: npm run test:delivery).
//
// Scenarios against the real site/play output:
//  1. Interrupted chunk fetch: the match screen shows Retry and recovers once
//     the network is back (no reload loop).
//  2. Version transition: a deploy replaces the entry + lazy chunks while a
//     page is open. Navigating to a match requests the removed chunk, receives
//     404, and the one-shot vite:preloadError handler reloads into the new HTML
//     and new chunks. No stale chunk URL is retried forever.
//  3. Rollback: the previous snapshot (old HTML + its old hashed chunks) still
//     loads and starts a match cleanly after the newer build was active.
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, normalize, sep } from 'node:path'
import assert from 'node:assert/strict'

const site = 'site'
const playDir = join(site, 'play')
if (!existsSync(join(playDir, 'index.html'))) {
  console.error('Missing site/play/index.html — run: npm run build:site-play')
  process.exit(1)
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
}

// Build a synthetic next deployment by renaming the entry and lane chunk
// hashes (what a real rebuild does) and updating every reference.
const temp = mkdtempSync(join(tmpdir(), 'breakout-delivery-'))
const buildB = join(temp, 'play')
cpSync(playDir, buildB, { recursive: true })
const bAssets = join(buildB, 'assets')
const assetNames = readdirSync(bAssets)
const oldIndexFile = assetNames.find((n) => /^index-[A-Za-z0-9_-]+\.js$/.test(n))
const oldArenaFile = assetNames.find((n) => /^Arena-[A-Za-z0-9_-]+\.js$/.test(n))
const oldThreeFile = assetNames.find((n) => /^three\.module-[A-Za-z0-9_-]+\.js$/.test(n))
const oldMarkerFile = assetNames.find((n) => /^Marker-[A-Za-z0-9_-]+\.js$/.test(n))
assert.ok(oldIndexFile && oldArenaFile && oldThreeFile && oldMarkerFile, 'lazy chunk names not found in build')
const newIndexFile = 'index-NewBuild01.js'
const newArenaFile = 'Arena-NewBuild01.js'
const renames = [
  [oldArenaFile, newArenaFile],
  [oldIndexFile, newIndexFile],
]
const swapText = (text) => {
  let out = text
  for (const [from, to] of renames) out = out.split(from).join(to)
  return out
}
for (const pattern of [join(buildB, 'index.html'), join(buildB, 'version.json')]) {
  writeFileSync(pattern, swapText(readFileSync(pattern, 'utf8')))
}
for (const name of readdirSync(bAssets)) {
  if (!/\.(js|css)$/.test(name)) continue
  const p = join(bAssets, name)
  const before = readFileSync(p, 'utf8')
  const after = swapText(before)
  if (after !== before) writeFileSync(p, after)
}
renameSync(join(bAssets, oldArenaFile), join(bAssets, newArenaFile))
renameSync(join(bAssets, oldIndexFile), join(bAssets, newIndexFile))
writeFileSync(
  join(buildB, 'version.json'),
  JSON.stringify({ build: 'newbuild0001', files: assetNames.length }) + '\n',
)

const state = {
  root: playDir,
  failArena: false,
  log: [],
}
const log = (status, path) => state.log.push({ status, path })

const server = createServer((req, res) => {
  if (req.method === 'POST' && (req.url || '').split('?')[0] === '/api/pulse') {
    req.resume()
    res.writeHead(202, { 'content-type': 'application/json' })
    res.end('{"ok":true}')
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405)
    res.end()
    return
  }
  const pathname = decodeURIComponent((req.url || '/').split('?')[0])
  if (state.failArena && /\/play\/assets\/(?:Arena|three\.module|Marker)-/.test(pathname)) {
    log(503, pathname)
    res.writeHead(503, { 'cache-control': 'no-store', 'content-type': 'text/plain' })
    res.end('simulated outage')
    return
  }
  let file
  let base
  if (pathname.startsWith('/play/')) {
    base = state.root
    const rel = pathname.slice('/play/'.length)
    file = normalize(join(state.root, rel === '' || rel.endsWith('/') ? rel + 'index.html' : rel))
  } else {
    base = site
    file = normalize(join(site, pathname.replace(/^\/+/, '') || 'index.html'))
  }
  if (!file.startsWith(normalize(base) + sep) && file !== normalize(base)) {
    res.writeHead(403)
    res.end()
    return
  }
  if (!existsSync(file)) {
    log(404, pathname)
    res.writeHead(404, { 'content-type': 'text/plain' })
    res.end('not found')
    return
  }
  const body = readFileSync(file)
  const html = extname(file) === '.html'
  log(200, pathname)
  res.writeHead(200, {
    'content-type': types[extname(file)] || 'application/octet-stream',
    // Same split production relies on: HTML revalidates, hashed assets cache.
    'cache-control': html ? 'public, max-age=0, must-revalidate' : 'public, max-age=31536000, immutable',
  })
  res.end(req.method === 'HEAD' ? undefined : body)
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${server.address().port}`

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })

async function openMenu(page) {
  await page.goto(origin + '/play/')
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

const pageErrors = []
const newPage = async (context) => {
  const page = await context.newPage()
  page.setDefaultTimeout(30000)
  page.on('pageerror', (error) => pageErrors.push(String(error)))
  return page
}

try {
  // -------------------------------------------------------------------------
  // 1. Interrupted connection -> Retry -> recovered
  // -------------------------------------------------------------------------
  state.root = playDir
  state.failArena = true
  state.log.length = 0
  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page1 = await newPage(ctx1)
  // Prevent the automatic one-shot reload so the manual Retry path is tested.
  await page1.addInitScript(() => {
    try {
      if (!sessionStorage.getItem('test.retry-seeded')) {
        sessionStorage.setItem('test.retry-seeded', '1')
        sessionStorage.setItem('breakout.chunk-reload.v1', String(Date.now()))
      }
    } catch {
      /* storage unavailable in this context */
    }
  })
  await openMenu(page1)
  await page1.getByRole('button', { name: 'Quick Match', exact: true }).click()
  const start1 = page1.getByRole('button', { name: 'Start match', exact: true })
  await start1.waitFor({ state: 'visible' })
  await start1.click()
  const retry = page1.getByRole('button', { name: 'Retry', exact: true })
  await retry.waitFor({ state: 'visible', timeout: 20000 })
  const loadingText = await page1.locator('.loading').innerText()
  assert.match(loadingText, /Could not load the field/i)
  assert.match(loadingText, /Arena-/i, 'error names the chunk that failed')
  assert.equal(await page1.locator('canvas[data-phase=ready]').count(), 0)
  assert.ok(
    state.log.some((r) => r.status === 503 && /\/play\/assets\/Arena-/.test(r.path)),
    'the interrupted Arena chunk should have failed',
  )
  state.failArena = false
  await retry.click()
  await page1.waitForSelector('canvas[data-phase=ready]', { timeout: 40000 })
  console.log('interrupted connection: Retry shown, recovered into ready match')
  await ctx1.close()

  // -------------------------------------------------------------------------
  // 2. Deploy replaces entry + lazy chunks while the page is open
  // -------------------------------------------------------------------------
  state.root = playDir
  state.failArena = false
  state.log.length = 0
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page2 = await newPage(ctx2)
  await openMenu(page2)
  const oldEntry = await page2.evaluate(
    () => [...document.scripts].map((s) => s.src).find((u) => /index-[^/]+\.js$/.test(u)) ?? '',
  )
  assert.ok(oldEntry.includes(oldIndexFile), `unexpected initial entry script: ${oldEntry}`)
  const loadsBefore = state.log.filter((r) => r.path === '/play/' && r.status === 200).length
  state.root = buildB
  const reloaded = page2.waitForEvent('load', { timeout: 20000 })
  await page2.getByRole('button', { name: 'Quick Match', exact: true }).click()
  await reloaded
  await page2.waitForSelector('.front', { timeout: 30000 })
  const look2 = page2.getByRole('button', { name: 'Look around', exact: true })
  if ((await look2.count()) > 0) {
    await look2.first().click()
    await page2.waitForTimeout(100)
  }
  const newEntry = await page2.evaluate(
    () => [...document.scripts].map((s) => s.src).find((u) => /index-[^/]+\.js$/.test(u)) ?? '',
  )
  assert.ok(newEntry.includes(newIndexFile), `expected new entry script after reload, got: ${newEntry}`)
  assert.notEqual(newEntry, oldEntry)
  const loadsAfter = state.log.filter((r) => r.path === '/play/' && r.status === 200).length
  assert.ok(loadsAfter > loadsBefore, 'the stale chunk error should reload the HTML shell once')
  assert.ok(
    state.log.some((r) => r.status === 404 && r.path.includes(oldArenaFile)),
    'old lazy chunk request should 404 after deploy',
  )
  assert.ok(
    state.log.every((r) => !(r.status === 503)),
    'transition must not need an outage response',
  )
  await enterMatch(page2)
  assert.ok(
    state.log.some((r) => r.status === 200 && r.path.includes(newArenaFile)),
    'new lazy chunk should load after reload',
  )
  const guard = await page2.evaluate(() => Number(sessionStorage.getItem('breakout.chunk-reload.v1')))
  assert.ok(Number.isFinite(guard) && guard > 0, 'one-shot reload guard timestamp must be stored')
  console.log('version transition: stale chunk 404 -> one reload -> new build match ready')
  await ctx2.close()

  // -------------------------------------------------------------------------
  // 3. Rollback to the previous snapshot
  // -------------------------------------------------------------------------
  state.root = playDir
  state.log.length = 0
  const ctx3 = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page3 = await newPage(ctx3)
  await openMenu(page3)
  await enterMatch(page3)
  assert.ok(
    state.log.some((r) => r.status === 200 && r.path.includes(oldArenaFile)),
    'rollback snapshot must serve its own hashed lazy chunk',
  )
  console.log('rollback: previous snapshot loads and starts a match')
  await ctx3.close()

  assert.deepEqual(pageErrors, [], `uncaught page errors: ${pageErrors.join('\n')}`)
  console.log(JSON.stringify({ ok: true, scenarios: 3, version: JSON.parse(readFileSync(join(playDir, 'version.json'), 'utf8')).build }))
} finally {
  await browser.close()
  await new Promise((resolve) => server.close(resolve))
  rmSync(temp, { recursive: true, force: true })
}
