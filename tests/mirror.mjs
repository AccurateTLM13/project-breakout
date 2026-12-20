// GitHub Pages mirror checks: explicit noindex meta (GitHub Pages ignores
// _headers), relative subpath assets, pulse disabled, no capture harness.
// Usage: node tests/mirror.mjs [mirror-output-dir]
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { extname, join, normalize, resolve, sep } from 'node:path'
import assert from 'node:assert/strict'

const HASHED = /-[A-Za-z0-9_-]{8}\.[a-z0-9]+$/
const repo = process.cwd()
let temp = null
let root = process.argv[2] ? resolve(process.argv[2]) : null
if (!root) {
  temp = mkdtempSync(join(tmpdir(), 'breakout-mirror-'))
  const viteBin = join(repo, 'node_modules', 'vite', 'bin', 'vite.js')
  const built = spawnSync(process.execPath, [viteBin, 'build', '--mode', 'mirror', '--outDir', temp], {
    cwd: repo,
    encoding: 'utf8',
  })
  if (built.status !== 0) {
    console.error(built.stdout)
    console.error(built.stderr)
    process.exit(1)
  }
  root = temp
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
let server
let browser
try {
  const html = readFileSync(join(root, 'index.html'), 'utf8')
  const version = JSON.parse(readFileSync(join(root, 'version.json'), 'utf8'))
  assert.ok(html.includes('<meta name="robots" content="noindex, nofollow" />'), 'mirror must carry explicit noindex meta')
  assert.ok(html.includes(`<meta name="pb-build" content="${version.build}" />`), 'mirror shell must embed pb-build')
  assert.ok(html.includes('https://accuratetlm13.github.io/project-breakout/'), 'mirror canonical missing')
  assert.ok(!existsSync(join(root, 'capture.html')), 'mirror must not ship capture harness')
  const assets = readdirSync(join(root, 'assets'))
  assert.ok(assets.length >= 10 && assets.every((name) => HASHED.test(name)), 'mirror assets must all be content-hashed')
  const entry = assets.find((name) => /^index-.*\.js$/.test(name))
  assert.ok(entry, 'mirror entry script missing')

  // The branded public shell must stay indexable when present.
  if (existsSync('site/play/index.html')) {
    const publicHtml = readFileSync('site/play/index.html', 'utf8')
    assert.ok(!/name=["']robots["'][^>]*noindex/i.test(publicHtml), 'public /play shell must not be noindex')
  }

  const prefix = '/project-breakout/'
  const requests = []
  let pulsePosts = 0
  server = createServer((req, res) => {
    requests.push({ method: req.method, url: req.url })
    if (req.method === 'POST' && (req.url || '').split('?')[0].endsWith('/api/pulse')) {
      pulsePosts++
      req.resume()
      res.writeHead(202, { 'content-type': 'application/json' })
      res.end('{"ok":true}')
      return
    }
    const pathname = decodeURIComponent((req.url || '/').split('?')[0])
    if (!pathname.startsWith(prefix)) {
      res.writeHead(404, { 'content-type': 'text/plain' })
      res.end('not found')
      return
    }
    const rel = pathname.slice(prefix.length)
    const base = normalize(root)
    const file = normalize(join(root, rel === '' || rel.endsWith('/') ? rel + 'index.html' : rel))
    if ((!file.startsWith(base + sep) && file !== base) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain' })
      res.end('not found')
      return
    }
    res.writeHead(200, {
      'content-type': types[extname(file)] || 'application/octet-stream',
      'cache-control': extname(file) === '.html' ? 'public, max-age=0, must-revalidate' : 'public, max-age=31536000, immutable',
    })
    res.end(readFileSync(file))
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const origin = `http://127.0.0.1:${server.address().port}`
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  const external = []
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text().slice(0, 200))
  })
  page.on('request', (request) => {
    if (request.url().startsWith('http') && !request.url().startsWith(origin)) external.push(request.url())
  })
  await page.goto(origin + prefix)
  await page.waitForSelector('.front', { timeout: 30000 })
  await page.waitForTimeout(600)
  assert.equal(pulsePosts, 0, 'mirror must make zero pulse requests')
  assert.equal(await page.evaluate(() => localStorage.getItem('breakout.seen.v1')), null)
  assert.deepEqual(external, [], `mirror external requests: ${external.join(', ')}`)
  assert.equal(await page.evaluate(() => Boolean(document.querySelector('.front'))), true)
  const robots = await page.locator('meta[name="robots"]').getAttribute('content')
  assert.equal(robots, 'noindex, nofollow')
  const capture = await page.request.get(origin + prefix + 'capture.html')
  assert.equal(capture.status(), 404)
  assert.ok(requests.some((r) => r.url.startsWith(prefix + 'assets/')))
  assert.deepEqual(errors, [], `mirror browser errors: ${errors.join('\n')}`)
  console.log(
    JSON.stringify({
      ok: true,
      build: version.build,
      assets: assets.length,
      pulsePosts,
      robots,
      prefixSmoke: true,
    }),
  )
} finally {
  if (browser) await browser.close()
  if (server) await new Promise((done) => server.close(done))
  if (temp) rmSync(temp, { recursive: true, force: true })
}
