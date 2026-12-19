// Reproducible before/after perf harness for the Project Breakout build.
//
// Serves a static directory with the Cloudflare Pages semantics production
// relies on (site/_headers, brotli/gzip, strong ETags on assets, no validators
// on HTML), then drives Chromium through cold, warm, menu and match visits
// while counting bytes actually written over the wire.
//
// Usage: node tools/measure.mjs --root site --url /play/ --label before
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib'
import { chromium } from 'playwright'

const HTML_TYPE = 'text/html; charset=utf-8'
const TEXT_TYPE = 'text/plain; charset=utf-8'
const TYPES = {
  html: HTML_TYPE,
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  svg: 'image/svg+xml',
  json: 'application/json; charset=utf-8',
  txt: TEXT_TYPE,
  xml: 'application/xml; charset=utf-8',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  woff2: 'font/woff2',
  ico: 'image/x-icon',
}
// Extensions Cloudflare compresses; everything else ships identity-encoded.
const TEXT_EXT = new Set(['html', 'js', 'mjs', 'css', 'svg', 'json', 'txt', 'xml'])
const HTML_CACHE = 'public, max-age=0, must-revalidate'
const ASSET_CACHE = 'public, max-age=300'

const USAGE = `Usage: node tools/measure.mjs [options]

  --root <dir>      static build to serve (default: site)
  --url <path>      entry path to load (default: /play/)
  --label <name>    report label (default: measure)
  --out <file>      JSON report path (default: reports/perf/<label>.json)
  --no-swiftshader  omit --enable-unsafe-swiftshader (no software WebGL)
`

function parseArgs(argv) {
  const opts = { root: 'site', url: '/play/', label: 'measure', out: '', swiftshader: true }
  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i]
    if (!raw.startsWith('--')) throw new Error(`Unexpected argument: ${raw}\n\n${USAGE}`)
    const eq = raw.indexOf('=')
    const name = eq === -1 ? raw : raw.slice(0, eq)
    const inline = eq === -1 ? undefined : raw.slice(eq + 1)
    const value = () => {
      const v = inline ?? argv[++i]
      if (v === undefined || v === '') throw new Error(`Missing value for ${name}\n\n${USAGE}`)
      return v
    }
    switch (name) {
      case '--root':
        opts.root = value()
        break
      case '--url':
        opts.url = value()
        break
      case '--label':
        opts.label = value()
        break
      case '--out':
        opts.out = value()
        break
      case '--no-swiftshader':
        if (inline !== undefined) throw new Error(`--no-swiftshader takes no value\n\n${USAGE}`)
        opts.swiftshader = false
        break
      default:
        throw new Error(`Unknown option: ${name}\n\n${USAGE}`)
    }
  }
  if (!opts.url.startsWith('/')) opts.url = '/' + opts.url
  if (!opts.out) opts.out = `reports/perf/${opts.label}.json`
  return opts
}

// ---------------------------------------------------------------------------
// Static server
// ---------------------------------------------------------------------------

const stats = []
const resetStats = () => {
  stats.length = 0
}

// Cloudflare Pages `_headers`: column-0 lines are path patterns, indented lines
// are `Name: value` headers belonging to the pattern above them.
function parseHeaders(text) {
  const rules = []
  let rule = null
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue
    if (!/^\s/.test(line)) {
      rule = { pattern: line.trim(), headers: [] }
      rules.push(rule)
      continue
    }
    const match = /^\s+([A-Za-z0-9-]+):\s*(.*?)\s*$/.exec(line)
    if (rule && match) rule.headers.push([match[1], match[2]])
  }
  return rules
}

// A trailing * is a prefix match; anything else is an exact match.
function matches(pattern, paths) {
  return pattern.endsWith('*')
    ? paths.some((p) => p.startsWith(pattern.slice(0, -1)))
    : paths.some((p) => p === pattern)
}

// Every matching rule applies in file order; the last value for a header wins.
function applyRules(rules, paths) {
  const merged = new Map()
  for (const rule of rules) {
    if (!matches(rule.pattern, paths)) continue
    for (const [name, value] of rule.headers) merged.set(name.toLowerCase(), { name, value })
  }
  return merged
}

function accepts(header, token) {
  if (!header) return false
  for (const part of header.split(',')) {
    const [name, ...params] = part.trim().split(';')
    if (name.trim().toLowerCase() !== token) continue
    const q = params.map((p) => p.trim().toLowerCase()).find((p) => p.startsWith('q='))
    if (q && Number(q.slice(2)) === 0) return false
    return true
  }
  return false
}

// Weak comparison, since Chromium revalidates with the tag it stored.
function etagMatches(header, etag) {
  if (!header) return false
  if (header.trim() === '*') return true
  return header
    .split(',')
    .map((t) => t.trim())
    .some((tag) => tag === etag || tag.replace(/^W\//, '') === etag)
}

function pathOf(req) {
  try {
    return decodeURIComponent(new URL(req.url || '/', 'http://127.0.0.1').pathname)
  } catch {
    return String(req.url || '/')
  }
}

function serveStatic(root, rules) {
  // File bytes, ETags and compressed variants are cached; a mtime change busts
  // both, so a rebuild mid-run is still picked up.
  const files = new Map()
  const encoded = new Map()

  const read = (abs) => {
    const mtimeMs = statSync(abs).mtimeMs
    const hit = files.get(abs)
    if (hit && hit.mtimeMs === mtimeMs) return hit
    const raw = readFileSync(abs)
    const etag = `"${createHash('sha1').update(raw).digest('hex').slice(0, 16)}"`
    const rec = { mtimeMs, raw, etag }
    files.set(abs, rec)
    return rec
  }

  const compress = (abs, rec, encoding) => {
    if (encoding === 'identity') return rec.raw
    const key = `${abs}\0${encoding}`
    const hit = encoded.get(key)
    if (hit && hit.mtimeMs === rec.mtimeMs) return hit.body
    const body =
      encoding === 'br'
        ? brotliCompressSync(rec.raw, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 5 } })
        : gzipSync(rec.raw, { level: 6 })
    encoded.set(key, { mtimeMs: rec.mtimeMs, body })
    return body
  }

  const reply = (req, res, status, body, headers = {}, type = 'error') => {
    const buf = Buffer.from(body, 'utf8')
    const out = { 'Content-Type': TEXT_TYPE, ...headers, 'Content-Length': String(buf.length) }
    res.writeHead(status, out)
    res.end(req.method === 'HEAD' ? undefined : buf)
    stats.push({
      path: pathOf(req),
      status,
      encoding: 'identity',
      wireBytes: req.method === 'HEAD' ? 0 : buf.length,
      rawBytes: buf.length,
      cacheControl: out['Cache-Control'] || '',
      type,
    })
  }

  const server = createServer((req, res) => {
    try {
      const method = req.method || 'GET'
      // Static harness has no Functions runtime; emulate the public API the
      // page calls (pulse beacons, apply) so requests do not 404/405 here.
      if (method === 'POST') {
        const apiPath = pathOf(req)
        req.resume()
        req.on('end', () => {
          if (apiPath === '/api/pulse' || apiPath === '/api/apply' || apiPath === '/api/events' || apiPath === '/api/feedback') {
            reply(req, res, apiPath === '/api/apply' ? 201 : 202, '{"ok":true}', { 'Content-Type': 'application/json; charset=utf-8' }, 'api')
          } else {
            reply(req, res, 404, '{"error":"not found"}', { 'Content-Type': 'application/json; charset=utf-8' }, 'api')
          }
        })
        return
      }
      if (method !== 'GET' && method !== 'HEAD') {
        reply(req, res, 405, 'Method Not Allowed\n', { Allow: 'GET, HEAD' })
        return
      }

      const pathname = pathOf(req)
      if (pathname.includes('\0')) {
        reply(req, res, 400, 'Bad Request\n')
        return
      }

      // Normalize Windows separators before the traversal check, then confirm
      // the resolved path really lives under the served root.
      const rel = pathname.replace(/\\/g, '/')
      if (rel.split('/').filter(Boolean).includes('..')) {
        reply(req, res, 403, 'Forbidden\n')
        return
      }
      // `/` and `/dir/` map to that directory's index.html.
      const file = rel === '/' || rel.endsWith('/') ? rel + 'index.html' : rel
      // Production evidence: Pages matches `_headers` against the REQUEST path
      // only. `/play/` did not inherit `/play/index.html`'s rule, and `/` did
      // not inherit `/index.html`'s rule, so index resolution must not add a
      // second candidate here.
      const candidates = [rel]
      const abs = resolve(root, '.' + file)
      if (abs !== root && !abs.startsWith(root + sep)) {
        reply(req, res, 403, 'Forbidden\n')
        return
      }
      // Cloudflare never serves its own control files.
      if (abs === join(root, '_headers') || abs === join(root, '_redirects')) {
        reply(req, res, 403, 'Forbidden\n')
        return
      }

      let rec
      try {
        if (!existsSync(abs) || !statSync(abs).isFile()) throw new Error('missing')
        rec = read(abs)
      } catch {
        reply(req, res, 404, '<!doctype html><meta charset="utf-8"><title>404</title><h1>404</h1>\n', {
          'Content-Type': HTML_TYPE,
          'Cache-Control': HTML_CACHE,
        }, '404')
        return
      }

      const ext = extname(abs).slice(1).toLowerCase()
      const ruleHeaders = applyRules(rules, candidates)
      const contentType = ruleHeaders.get('content-type')?.value || TYPES[ext] || 'application/octet-stream'
      const cacheControl =
        ruleHeaders.get('cache-control')?.value || (ext === 'html' ? HTML_CACHE : ASSET_CACHE)

      const accept = req.headers['accept-encoding']
      const encoding = TEXT_EXT.has(ext)
        ? accepts(accept, 'br')
          ? 'br'
          : accepts(accept, 'gzip')
            ? 'gzip'
            : 'identity'
        : 'identity'
      const body = compress(abs, rec, encoding)

      // Production HTML responses carried no ETag/Last-Modified, so a warm
      // visit refetches the document; assets get a strong content ETag.
      const etag = ext === 'html' ? null : rec.etag

      const headers = {}
      for (const { name, value } of ruleHeaders.values()) {
        const lower = name.toLowerCase()
        if (lower === 'content-type' || lower === 'content-length' || lower === 'content-encoding') continue
        if (lower === 'etag' || lower === 'vary' || lower === 'cache-control') continue
        if (lower === 'connection' || lower === 'transfer-encoding') continue
        headers[name] = value
      }
      headers['Content-Type'] = contentType
      headers['Cache-Control'] = cacheControl
      if (etag) headers.ETag = etag
      if (encoding !== 'identity') {
        headers['Content-Encoding'] = encoding
        headers.Vary = 'Accept-Encoding'
      }

      if (etag && etagMatches(req.headers['if-none-match'], etag)) {
        res.writeHead(304, headers)
        res.end()
        stats.push({
          path: pathname,
          status: 304,
          encoding,
          wireBytes: 0,
          rawBytes: 0,
          cacheControl,
          type: ext,
        })
        return
      }

      headers['Content-Length'] = String(body.length)
      res.writeHead(200, headers)
      res.end(method === 'HEAD' ? undefined : body)
      stats.push({
        path: pathname,
        status: 200,
        encoding,
        wireBytes: method === 'HEAD' ? 0 : body.length,
        rawBytes: rec.raw.length,
        cacheControl,
        type: ext,
      })
    } catch (err) {
      if (!res.headersSent) reply(req, res, 500, 'Internal Server Error\n')
      else res.end()
      console.error('measure: server error:', err?.message ?? err)
    }
  })

  return {
    listen: () =>
      new Promise((ok, fail) => {
        server.once('error', fail)
        server.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${server.address().port}`))
      }),
    close: () =>
      new Promise((ok) => {
        server.closeAllConnections()
        server.close(() => ok())
      }),
  }
}

// ---------------------------------------------------------------------------
// Snapshots
// ---------------------------------------------------------------------------

const sum = (rows, key) => rows.reduce((n, row) => n + row[key], 0)

function snapshot(phase, timings) {
  const rows = stats.map((row) => ({ ...row }))
  const byType = {}
  for (const row of rows) byType[row.type] = (byType[row.type] || 0) + row.wireBytes
  return {
    phase,
    ...timings,
    requestCount: rows.length,
    wireBytes: sum(rows, 'wireBytes'),
    rawBytes: sum(rows, 'rawBytes'),
    revalidations304: rows.filter((row) => row.status === 304).length,
    byType,
    paths: rows.map(({ path, status, wireBytes }) => ({ path, status, wireBytes })),
    requests: rows,
  }
}

// ---------------------------------------------------------------------------
// Browser flow
// ---------------------------------------------------------------------------

async function waitMenu(page) {
  await page.waitForSelector('.front', { timeout: 30000 })
  // The first visit opens the alpha welcome; dismiss it so the menu is live.
  const look = page.getByRole('button', { name: 'Look around', exact: true })
  if ((await look.count()) > 0) {
    await look.first().click()
    await page.waitForTimeout(100)
  }
}

async function startMatch(page) {
  await page.getByRole('button', { name: 'Quick Match', exact: true }).click()
  const start = page.getByRole('button', { name: 'Start match', exact: true })
  await start.waitFor({ state: 'visible', timeout: 30000 })
  await start.click()
  await page.waitForSelector('canvas[data-phase=ready]', { timeout: 30000 })
}

const mb = (n) => `${(n / 1048576).toFixed(2)} MB`
const ms = (n) => (n === undefined ? '-' : `${n} ms`)

function summarize(report, out) {
  console.log(`label      ${report.label}`)
  console.log(`root       ${report.root}   url ${report.url}`)
  console.log(`chromium   ${report.chromium}`)
  for (const [name, p] of Object.entries(report.phases)) {
    const ready = p.menuReadyMs !== undefined ? `menu ${ms(p.menuReadyMs)}` : `match ${ms(p.matchReadyMs)}`
    const cache = p.revalidations304 ? `, ${p.revalidations304}x304` : ''
    console.log(
      `${name.padEnd(10)} ${mb(p.wireBytes).padStart(9)} wire  ${mb(p.rawBytes).padStart(9)} raw  ` +
        `${String(p.requestCount).padStart(3)} req  ${ready}${cache}`,
    )
  }
  if (report.totals?.coldToMatch) {
    console.log(
      `cumulative cold->ready match ${mb(report.totals.coldToMatch.wireBytes)} wire  ` +
        `${String(report.totals.coldToMatch.requestCount).padStart(3)} req  ` +
        `(menu-only reduction is separate; matchCold is incremental after menu)`,
    )
  }
  const perf = report.heap.performance
  if (perf) {
    console.log(`heap       ${mb(perf.usedJSHeapSize)} used / ${mb(perf.totalJSHeapSize)} total (limit ${mb(perf.jsHeapSizeLimit)})`)
  } else if (report.heap.cdp) {
    console.log(`heap       ${mb(report.heap.cdp.usedSize)} used (CDP)`)
  }
  if (report.canvas) {
    console.log(`canvas     ${report.canvas.canvasW}x${report.canvas.canvasH} phase=${report.canvas.phase}`)
  }
  console.log(`out        ${out}`)
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const root = resolve(opts.root)
  if (!existsSync(join(root, 'index.html'))) {
    throw new Error(
      `Missing ${join(root, 'index.html')}. Build the site first (npm run build:site-play) or pass --root <dir>.`,
    )
  }

  const headersFile = join(root, '_headers')
  const rules = existsSync(headersFile) ? parseHeaders(readFileSync(headersFile, 'utf8')) : []
  const site = serveStatic(root, rules)
  const origin = await site.listen()

  const launchArgs = ['--enable-precise-memory-info']
  if (opts.swiftshader) launchArgs.unshift('--enable-unsafe-swiftshader')
  const browser = await chromium.launch({ args: launchArgs })
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()

  const errors = []
  let phase = 'boot'
  page.on('pageerror', (err) => {
    errors.push({ phase, kind: 'pageerror', text: String(err?.message ?? err) })
  })
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return
    const text = msg.text()
    if (/favicon/i.test(text)) return // the build ships no favicon; ignore that 404 noise
    errors.push({ phase, kind: 'console', text })
  })

  const phases = {}
  try {
    // cold: a brand new context has an empty HTTP cache
    resetStats()
    phase = 'cold'
    const coldStart = Date.now()
    await page.goto(origin + opts.url, { waitUntil: 'load', timeout: 60000 })
    await waitMenu(page)
    const coldMenuMs = Date.now() - coldStart
    await page.waitForTimeout(250) // let late art settle before counting bytes
    phases.cold = snapshot('cold', { menuReadyMs: coldMenuMs })

    // warm: reload with the cache intact; HTML has no ETag, so it refetches
    resetStats()
    phase = 'warm'
    const warmStart = Date.now()
    await page.reload({ waitUntil: 'load', timeout: 60000 })
    await waitMenu(page)
    const warmMenuMs = Date.now() - warmStart
    await page.waitForTimeout(250)
    phases.warm = snapshot('warm', { menuReadyMs: warmMenuMs })

    // matchCold: first trip to the match screen, so match-only assets are cold
    resetStats()
    phase = 'matchCold'
    const matchColdStart = Date.now()
    await startMatch(page)
    const matchColdMs = Date.now() - matchColdStart
    await page.waitForTimeout(400)
    phases.matchCold = snapshot('matchCold', { matchReadyMs: matchColdMs })

    // warmMatch: full menu + match cycle with everything already cached
    resetStats()
    phase = 'warmMatch'
    await page.reload({ waitUntil: 'load', timeout: 60000 })
    await waitMenu(page)
    const warmMatchStart = Date.now()
    await startMatch(page)
    const warmMatchMs = Date.now() - warmMatchStart
    await page.waitForTimeout(400)
    phases.warmMatch = snapshot('warmMatch', { matchReadyMs: warmMatchMs })

    phase = 'heap'
    const cdp = await context.newCDPSession(page)
    const cdpHeap = await cdp.send('Runtime.getHeapUsage')
    await cdp.detach()
    const perfHeap = await page.evaluate(() => {
      const memory = performance.memory
      return memory
        ? {
            usedJSHeapSize: memory.usedJSHeapSize,
            totalJSHeapSize: memory.totalJSHeapSize,
            jsHeapSizeLimit: memory.jsHeapSizeLimit,
          }
        : null
    })
    const canvas = await page.evaluate(() => {
      const el = document.querySelector('canvas')
      return el ? { canvasW: el.width, canvasH: el.height, phase: el.dataset.phase ?? null } : null
    })

    const coldToMatch = {
      wireBytes: phases.cold.wireBytes + phases.matchCold.wireBytes,
      rawBytes: phases.cold.rawBytes + phases.matchCold.rawBytes,
      requestCount: phases.cold.requestCount + phases.matchCold.requestCount,
    }
    const report = {
      label: opts.label,
      root: opts.root,
      url: opts.url,
      chromium: browser.version(),
      measuredAt: new Date().toISOString(),
      phases,
      totals: {
        coldToMatch,
        warmMatch: {
          wireBytes: phases.warmMatch.wireBytes,
          rawBytes: phases.warmMatch.rawBytes,
          requestCount: phases.warmMatch.requestCount,
        },
      },
      heap: { cdp: cdpHeap, performance: perfHeap },
      canvas,
      errors,
    }
    const out = resolve(opts.out)
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, JSON.stringify(report, null, 2) + '\n')

    summarize(report, opts.out)
    if (errors.length) {
      console.error(`\n${errors.length} page error(s):`)
      for (const error of errors.slice(0, 10)) {
        console.error(`  [${error.phase}] ${error.text.slice(0, 300)}`)
      }
      process.exitCode = 1
    }
  } catch (err) {
    console.error(`\nmeasure failed during phase "${phase}": ${err?.stack ?? err}`)
    try {
      const html = await page.content()
      console.error('\n--- page body (first 800 chars) ---')
      console.error(html.slice(0, 800))
    } catch {
      // page already closed; nothing useful to print
    }
    process.exitCode = 1
  } finally {
    await context.close().catch(() => {})
    await browser.close().catch(() => {})
    await site.close()
  }
}

main().catch((err) => {
  console.error(err?.message ?? err)
  process.exit(1)
})
