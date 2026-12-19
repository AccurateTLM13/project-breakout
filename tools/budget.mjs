// Delivery and bandwidth budget gate (provisional budgets from the P6 plan).
//
//   node tools/budget.mjs [--current reports/perf/current.json]
//                         [--baseline reports/perf/baseline.json]
//                         [--site site] [--dist dist]
//
// Checks measured wire bytes from tools/measure.mjs against the budgets and
// against the recorded baseline, then checks the static delivery invariants
// that make those measurements hold: tiny HTML shell, hashed assets, cache
// headers, lazy match chunks, version metadata and the standalone single file.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const opts = {
  current: 'reports/perf/current.json',
  baseline: 'reports/perf/baseline.json',
  site: 'site',
  dist: 'dist',
}
for (let i = 2; i < process.argv.length; i++) {
  const arg = process.argv[i]
  const match = /^--([a-z]+)(?:=(.*))?$/.exec(arg)
  if (!match || !(match[1] in opts)) {
    console.error(`Unknown option: ${arg}`)
    process.exit(2)
  }
  const value = match[2] ?? process.argv[++i]
  if (!value) {
    console.error(`Missing value for --${match[1]}`)
    process.exit(2)
  }
  opts[match[1]] = value
}

const MIB = 1024 * 1024
const KIB = 1024
// Provisional budgets (P6). Keep them as explicit constants so a change is a
// deliberate review decision, not drift in a test threshold.
const BUDGET_INITIAL_WIRE = 1.6 * MIB
const BUDGET_REPEAT_WIRE = 15 * KIB
const MIN_REDUCTION_INITIAL = 0.39
const MIN_REDUCTION_REPEAT = 0.99
const MAX_SHELL_BYTES = 32 * KIB
const IMMUTABLE = /max-age=31536000\b.*\bimmutable\b/i
const REVALIDATE = /^public,\s*max-age=0,\s*must-revalidate$/i
const MUTABLE_300 = /^public,\s*max-age=300,\s*must-revalidate$/i
const HASHED_FILE = /-[A-Za-z0-9_-]{8}\.[a-z0-9]+$/
const matchesRule = (pattern, path) =>
  pattern.endsWith('*') ? path.startsWith(pattern.slice(0, -1)) : path === pattern
function walkFiles(dir, base = dir, out = []) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walkFiles(full, base, out)
    else out.push('/' + full.slice(base.length + 1).replace(/\\/g, '/'))
  }
  return out
}

const checks = []
const check = (name, pass, detail) => checks.push({ name, pass: Boolean(pass), detail })
const fmtBytes = (n) => `${Math.round(n).toLocaleString('en-US')} B (${(n / KIB).toFixed(1)} KiB)`
const pct = (n) => `${(n * 100).toFixed(1)}%`

const readJson = (file, label) => {
  if (!existsSync(file)) {
    console.error(`budget: missing ${label} file ${file}`)
    process.exit(1)
  }
  return JSON.parse(readFileSync(file, 'utf8'))
}

const baseline = readJson(opts.baseline, 'baseline')
const current = readJson(opts.current, 'current measurement')
const cold = current.phases?.cold
const warm = current.phases?.warm
const matchCold = current.phases?.matchCold
const warmMatch = current.phases?.warmMatch
const baseCold = baseline.phases?.cold
const baseWarm = baseline.phases?.warm

if (!cold || !warm || !matchCold || !warmMatch || !baseCold || !baseWarm) {
  console.error('budget: current/baseline JSON is missing a required phase (cold, warm, matchCold, warmMatch)')
  process.exit(1)
}

// ---------------------------------------------------------------------------
// Measured budgets
// ---------------------------------------------------------------------------
const initialReduction = 1 - cold.wireBytes / baseCold.wireBytes
const repeatReduction = 1 - warm.wireBytes / baseWarm.wireBytes

check(
  'initial wire <= 1.60 MiB',
  cold.wireBytes <= BUDGET_INITIAL_WIRE,
  `${fmtBytes(cold.wireBytes)} vs budget ${fmtBytes(BUDGET_INITIAL_WIRE)}`,
)
check(
  'repeat wire <= 15 KiB',
  warm.wireBytes <= BUDGET_REPEAT_WIRE,
  `${fmtBytes(warm.wireBytes)} vs budget ${fmtBytes(BUDGET_REPEAT_WIRE)}`,
)
check(
  `initial reduction >= ${pct(MIN_REDUCTION_INITIAL)} vs baseline`,
  initialReduction >= MIN_REDUCTION_INITIAL,
  `${pct(initialReduction)} (${fmtBytes(baseCold.wireBytes)} -> ${fmtBytes(cold.wireBytes)})`,
)
check(
  `repeat reduction >= ${pct(MIN_REDUCTION_REPEAT)} vs baseline`,
  repeatReduction >= MIN_REDUCTION_REPEAT,
  `${pct(repeatReduction)} (${fmtBytes(baseWarm.wireBytes)} -> ${fmtBytes(warm.wireBytes)})`,
)

// ---------------------------------------------------------------------------
// Measured behaviour (lazy loading, caching, recovery headroom)
// ---------------------------------------------------------------------------
const isAssetPath = (p) => /^\/play\/assets\//.test(p)
const isMatchOnly = (p) => /^\/play\/assets\/(three\.module|Arena|Replay|Marker)-/.test(p)
const isHtmlPath = (p) => p === '/play/' || p === '/play/index.html'

const coldUrls = cold.requests.map((r) => r.path)
check(
  'menu visit does not download match-only chunks',
  !coldUrls.some(isMatchOnly),
  coldUrls.filter(isMatchOnly).join(', ') || 'no three/Arena/Replay/Marker requests',
)
check(
  'menu visit downloads only HTML, entry JS/CSS, cover art, fonts and the pulse beacon',
  cold.byType &&
    !cold.byType.three &&
    coldUrls.filter(isAssetPath).every((p) => /^\/play\/assets\/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8}\.[a-z0-9]+$/.test(p)),
  `byType ${JSON.stringify(cold.byType)}`,
)
check(
  'match entry fetches the lazy match chunks',
  matchCold.requests.some((r) => /^\/play\/assets\/Arena-/.test(r.path)) &&
    matchCold.requests.some((r) => /^\/play\/assets\/three\.module-/.test(r.path)),
  matchCold.requests
    .filter((r) => /^\/play\/assets\/(Arena|three\.module|Replay|Marker)-/.test(r.path))
    .map((r) => r.path)
    .join(', ') || 'none',
)
check(
  'repeat visit makes no asset requests',
  warm.requests.every((r) => !isAssetPath(r.path)),
  warm.requests.map((r) => `${r.status} ${r.path}`).join(', '),
)
const assetReqs = [...cold.requests, ...matchCold.requests].filter((r) => isAssetPath(r.path))
const assetCacheOk = assetReqs.length > 0 && assetReqs.every((r) => IMMUTABLE.test(r.cacheControl))
check(
  'hashed assets are served immutable for 1 year',
  assetCacheOk,
  `${assetReqs.filter((r) => IMMUTABLE.test(r.cacheControl)).length}/${assetReqs.length} asset responses immutable`,
)
const htmlReqs = [cold, warm, matchCold, warmMatch].flatMap((p) =>
  p.requests.filter((r) => isHtmlPath(r.path)),
)
check(
  'HTML shell revalidates on every navigation',
  htmlReqs.length > 0 && htmlReqs.every((r) => REVALIDATE.test(r.cacheControl)),
  htmlReqs[0]?.cacheControl ?? 'no HTML response recorded',
)
check(
  'measured run had no page errors',
  Array.isArray(current.errors) && current.errors.length === 0,
  JSON.stringify(current.errors ?? 'missing'),
)
check(
  'warm browser reload stays fast',
  typeof warm.menuReadyMs === 'number' && warm.menuReadyMs < 1500,
  `${warm.menuReadyMs} ms (cold ${cold.menuReadyMs} ms, cold match ${matchCold.matchReadyMs} ms)`,
)

// ---------------------------------------------------------------------------
// Static invariants: site/play shell + assets + version
// ---------------------------------------------------------------------------
const playDir = join(opts.site, 'play')
const shellPath = join(playDir, 'index.html')
if (!existsSync(shellPath)) {
  console.error(`budget: missing ${shellPath} - run: npm run build:site-play`)
  process.exit(1)
}
const shell = readFileSync(shellPath, 'utf8')
const shellBytes = Buffer.byteLength(shell)
check(
  `HTML shell <= 32 KiB raw`,
  shellBytes <= MAX_SHELL_BYTES,
  fmtBytes(shellBytes),
)
check(
  'HTML shell has no inline raster art',
  !/data:image\/(jpeg|webp|png)/i.test(shell),
  `${(shell.match(/data:image\/(jpeg|webp|png)/gi) || []).length} inline raster matches`,
)
check(
  'HTML shell loads only content-hashed assets',
  (() => {
    const refs = [...shell.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1])
    const local = refs.filter((u) => !/^(?:https?:|data:|#)/.test(u))
    const assets = local.filter((u) => /assets\//.test(u))
    return (
      assets.length >= 2 &&
      assets.every((u) => /(?:^\.\/|\/)assets\/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8}\.[a-z0-9]+$/.test(u)) &&
      assets.every((u) => existsSync(join(playDir, u.replace(/^\.\//, '').replace(/^\/play\//, ''))))
    )
  })(),
  [...shell.matchAll(/(?:src|href)="([^"]*assets\/[^"]+)"/g)].map((m) => m[1]).join(', '),
)
const hashRe = /-[A-Za-z0-9_-]{8}\.[a-z0-9]+$/
const assetFiles = existsSync(join(playDir, 'assets')) ? readdirSync(join(playDir, 'assets')) : []
check(
  'assets/ contains only content-hashed files',
  assetFiles.length >= 10 && assetFiles.every((f) => hashRe.test(f)),
  `${assetFiles.length} files${assetFiles.filter((f) => !hashRe.test(f)).length ? `, unhashed: ${assetFiles.filter((f) => !hashRe.test(f)).join(', ')}` : ''}`,
)
const artFiles = assetFiles.filter((f) => f.endsWith('.webp'))
const fontFiles = assetFiles.filter((f) => f.endsWith('.woff2'))
check(
  'web build emits art and font files separately',
  artFiles.length >= 5 && fontFiles.length >= 7,
  `${artFiles.length} webp, ${fontFiles.length} woff2 (at least 5 / 7 expected)`,
)
check(
  'alpha-only capture harness absent from site/play',
  !existsSync(join(playDir, 'capture.html')) && !existsSync(join(playDir, '_headers')),
  'capture.html and nested _headers must not ship under /play/',
)
const versionPath = join(playDir, 'version.json')
const version = existsSync(versionPath) ? JSON.parse(readFileSync(versionPath, 'utf8')) : null
check(
  'version.json identifies the build',
  Boolean(version && /^[a-f0-9]{12}$/.test(version.build) && Number.isInteger(version.files) && version.files > 0),
  version ? `build ${version.build}, ${version.files} files` : 'missing',
)
check(
  'HTML shell embeds the matching pb-build id',
  Boolean(version && shell.includes(`<meta name="pb-build" content="${version.build}" />`)),
  version ? `pb-build ${version.build}` : 'missing version',
)
if (existsSync(join('dist-web', 'version.json')) && version) {
  const webVersion = JSON.parse(readFileSync(join('dist-web', 'version.json'), 'utf8'))
  check(
    'site/play version matches dist-web build',
    webVersion.build === version.build,
    `${webVersion.build} vs ${version.build}`,
  )
}

// ---------------------------------------------------------------------------
// Static invariants: site/_headers (the file production Cloudflare serves)
// ---------------------------------------------------------------------------
function parseHeadersFile(file) {
  const rules = []
  let rule = null
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue
    if (!/^\s/.test(line)) {
      rule = { pattern: line.trim(), headers: {} }
      rules.push(rule)
      continue
    }
    const m = /^\s+([A-Za-z0-9-]+):\s*(.*?)\s*$/.exec(line)
    if (rule && m) rule.headers[m[1].toLowerCase()] = m[2]
  }
  return rules
}
const headersPath = join(opts.site, '_headers')
if (!existsSync(headersPath)) {
  check('site/_headers exists', false, headersPath)
} else {
  const rules = parseHeadersFile(headersPath)
  const exact = (pattern) => rules.find((r) => r.pattern === pattern)?.headers ?? {}
  for (const pattern of ['/', '/index.html', '/play/', '/play/index.html', '/play/version.json']) {
    check(
      `_headers ${pattern} revalidates`,
      REVALIDATE.test(exact(pattern)['cache-control'] ?? ''),
      exact(pattern)['cache-control'] ?? 'missing',
    )
  }
  for (const pattern of ['/play/assets/*']) {
    check(
      `_headers ${pattern} is immutable 1 year`,
      IMMUTABLE.test(exact(pattern)['cache-control'] ?? ''),
      exact(pattern)['cache-control'] ?? 'missing',
    )
  }
  for (const pattern of ['/assets/*', '/styles.css', '/app.js', '/mark.svg', '/robots.txt', '/sitemap.xml']) {
    const value = exact(pattern)['cache-control'] ?? ''
    check(
      `_headers ${pattern} has an explicit mutable policy`,
      MUTABLE_300.test(value) && !/immutable/i.test(value),
      value || 'missing',
    )
  }
  {
    const og = exact('/og.jpg')['cache-control'] ?? ''
    check(
      '_headers /og.jpg is explicit and not immutable',
      /^public,\s*max-age=\d+$/i.test(og) && !/immutable/i.test(og),
      og || 'missing',
    )
  }
  const immutableRules = rules.filter((r) => /immutable/i.test(r.headers['cache-control'] ?? ''))
  const immutableViolations = []
  for (const file of walkFiles(opts.site).filter((p) => !p.startsWith('/play/assets/'))) {
    for (const rule of immutableRules) {
      if (matchesRule(rule.pattern, file) && !HASHED_FILE.test(file.slice(file.lastIndexOf('/') + 1))) {
        immutableViolations.push(`${rule.pattern} -> ${file}`)
      }
    }
  }
  check(
    'immutable caching only matches content-versioned files',
    immutableViolations.length === 0,
    immutableViolations.join(', ') || 'no unhashed landing file matched by immutable rules',
  )
  {
    const publicHeaders = join('public', '_headers')
    const publicRules = existsSync(publicHeaders) ? parseHeadersFile(publicHeaders) : []
    const publicImmutable = publicRules.filter((r) => /immutable/i.test(r.headers['cache-control'] ?? ''))
    const badPatterns = publicImmutable.filter((r) => r.pattern !== '/assets/*').map((r) => r.pattern)
    const badFiles = walkFiles(join('dist-web', 'assets'), join('dist-web', 'assets'))
      .filter((name) => !HASHED_FILE.test(name.slice(1)))
      .map((name) => name.slice(1))
    check(
      'public/_headers immutable rule is limited to hashed build assets',
      badPatterns.length === 0 && badFiles.length === 0,
      badPatterns.length || badFiles.length
        ? `bad patterns: ${badPatterns.join(', ') || 'none'}; unhashed dist-web assets: ${badFiles.join(', ') || 'none'}`
        : 'patterns /assets/*, all dist-web assets hashed',
    )
  }
  const wildcard = exact('/*')
  check(
    '_headers /* keeps the security baseline',
    wildcard['x-content-type-options'] === 'nosniff' &&
      wildcard['x-frame-options'] === 'DENY' &&
      wildcard['referrer-policy'] === 'no-referrer' &&
      Boolean(wildcard['permissions-policy']) &&
      Boolean(wildcard['cross-origin-opener-policy']),
    JSON.stringify(wildcard),
  )
  const htmlPatterns = new Set([
    '/',
    '/index.html',
    '/play/',
    '/play/index.html',
    '/play/version.json',
    '/404.html',
    '/privacy.html',
    '/terms.html',
    '/tester-agreement.html',
  ])
  check(
    '_headers HTML rules do not regress to max-age=300',
    rules
      .filter((r) => htmlPatterns.has(r.pattern))
      .every((r) => !/max-age=300\b/.test(r.headers['cache-control'] ?? '')),
    rules
      .filter((r) => htmlPatterns.has(r.pattern) && /max-age=300\b/.test(r.headers['cache-control'] ?? ''))
      .map((r) => r.pattern)
      .join(', ') || 'none',
  )
}

// ---------------------------------------------------------------------------
// Static invariants: standalone single file (dist/index.html)
// ---------------------------------------------------------------------------
const standalonePath = join(opts.dist, 'index.html')
if (!existsSync(standalonePath)) {
  check('standalone dist/index.html exists', false, `${standalonePath} - run: npm run build`)
} else {
  const standalone = readFileSync(standalonePath, 'utf8')
  check(
    'standalone build is self-contained (no assets/ references)',
    !/assets\//.test(standalone),
    `${(standalone.match(/assets\//g) || []).length} assets/ references`,
  )
  check(
    'standalone build inlines the art files and fonts',
    (standalone.match(/data:image\/webp;base64,/g) || []).length >= 5 &&
      (standalone.match(/data:font\/woff2;base64,/g) || []).length >= 7,
    `${(standalone.match(/data:image\/webp;base64,/g) || []).length} webp, ${(standalone.match(/data:font\/woff2;base64,/g) || []).length} woff2`,
  )
  check(
    'standalone build has no external script/stylesheet tags',
    !/<script[^>]+\bsrc=/.test(standalone) && !/<link[^>]+rel=["']stylesheet["']/.test(standalone),
    `${standalonePath} ${fmtBytes(statSync(standalonePath).size)}`,
  )
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------
let failed = 0
for (const c of checks) {
  if (!c.pass) failed++
  console.log(`${c.pass ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? ` — ${c.detail}` : ''}`)
}
console.log(
  `\nbudget: ${checks.length - failed}/${checks.length} checks passed; ` +
    `initial ${fmtBytes(cold.wireBytes)} (-${pct(initialReduction)}), ` +
    `repeat ${fmtBytes(warm.wireBytes)} (-${pct(repeatReduction)}), ` +
    `match +${fmtBytes(matchCold.wireBytes)}`,
)
if (failed) process.exit(1)
