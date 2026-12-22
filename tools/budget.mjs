// Delivery and bandwidth budget gate.
//
//   node tools/budget.mjs [--current reports/perf/current.json]
//                         [--reference reports/perf/reference.json]
//                         [--baseline reports/perf/baseline.json]
//                         [--site site] [--dist dist]
//
// Three distinct kinds of performance guard:
//  - Absolute ceilings: hard upper bounds for the measured phases (menu,
//    repeat, incremental match, cumulative cold-to-match, warm match).
//  - Build-to-build regression budgets: tight limits relative to the accepted
//    reports/perf/reference.json measurement.
//  - Legacy baseline floors: minimum improvement over the single-file baseline.
//  Plus static invariants for shell/assets/cache headers/version/standalone.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const opts = {
  current: 'reports/perf/current.json',
  reference: 'reports/perf/reference.json',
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

const KIB = 1024
// Absolute wire-byte ceilings. These are hard UX bounds, deliberately much
// tighter than the old 1.60 MiB / 15 KiB provisional values.
const CEILINGS = {
  cold: 512 * KIB, // 524,288 B
  warm: 4 * KIB, // 4,096 B
  matchCold: 2_000_000, // 2.00 MB decimal
  cumulative: 2_500_000, // 2.50 MB decimal
  warmMatch: 4 * KIB, // 4,096 B
}
// Regression budgets relative to reports/perf/reference.json. Wire-byte
// measurements are deterministic for a fixed build, so these are tight.
const REGRESSION = {
  cold: { add: 16 * KIB, mult: 1.03, label: 'reference + max(16 KiB, 3%)' },
  warm: { add: 512, mult: 1.1, label: 'reference + max(512 B, 10%)' },
  matchCold: { add: 32 * KIB, mult: 1.02, label: 'reference + max(32 KiB, 2%)' },
  cumulative: { add: 32 * KIB, mult: 1.015, label: 'reference + max(32 KiB, 1.5%)' },
  warmMatch: { add: 512, mult: 1.1, label: 'reference + max(512 B, 10%)' },
}
const MIN_REDUCTION_INITIAL = 0.81
const MIN_REDUCTION_REPEAT = 0.99
const MAX_SHELL_BYTES = 32 * KIB
const regressionLimit = (referenceWire, rule) =>
  Math.max(referenceWire + rule.add, Math.ceil(referenceWire * rule.mult))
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
const reference = readJson(opts.reference, 'reference measurement')
const current = readJson(opts.current, 'current measurement')
const cold = current.phases?.cold
const warm = current.phases?.warm
const matchCold = current.phases?.matchCold
const warmMatch = current.phases?.warmMatch
const refCold = reference.phases?.cold
const refWarm = reference.phases?.warm
const refMatchCold = reference.phases?.matchCold
const refWarmMatch = reference.phases?.warmMatch
const baseCold = baseline.phases?.cold
const baseWarm = baseline.phases?.warm

if (
  !cold ||
  !warm ||
  !matchCold ||
  !warmMatch ||
  !refCold ||
  !refWarm ||
  !refMatchCold ||
  !refWarmMatch ||
  !baseCold ||
  !baseWarm
) {
  console.error('budget: current/reference/baseline JSON is missing a required phase (cold, warm, matchCold, warmMatch)')
  process.exit(1)
}
const cumulative = {
  wireBytes: cold.wireBytes + matchCold.wireBytes,
  rawBytes: (cold.rawBytes ?? 0) + (matchCold.rawBytes ?? 0),
  requestCount: (cold.requestCount ?? 0) + (matchCold.requestCount ?? 0),
}
const refCumulative = {
  wireBytes: refCold.wireBytes + refMatchCold.wireBytes,
  rawBytes: (refCold.rawBytes ?? 0) + (refMatchCold.rawBytes ?? 0),
  requestCount: (refCold.requestCount ?? 0) + (refMatchCold.requestCount ?? 0),
}

// ---------------------------------------------------------------------------
// Measured budgets: absolute ceilings, regression budgets, legacy floors
// ---------------------------------------------------------------------------
const initialReduction = 1 - cold.wireBytes / baseCold.wireBytes
const repeatReduction = 1 - warm.wireBytes / baseWarm.wireBytes
const measured = { cold, warm, matchCold, cumulative, warmMatch }
const referencePhases = { cold: refCold, warm: refWarm, matchCold: refMatchCold, cumulative: refCumulative, warmMatch: refWarmMatch }
const labels = {
  cold: 'cold menu',
  warm: 'repeat menu',
  matchCold: 'incremental match',
  cumulative: 'cold-to-match cumulative',
  warmMatch: 'warm match cycle',
}
for (const phase of ['cold', 'warm', 'matchCold', 'cumulative', 'warmMatch']) {
  const ceiling = CEILINGS[phase]
  check(
    `absolute ceiling: ${labels[phase]} wire <= ${fmtBytes(ceiling)}`,
    measured[phase].wireBytes <= ceiling,
    `${fmtBytes(measured[phase].wireBytes)} (headroom ${fmtBytes(ceiling - measured[phase].wireBytes)})`,
  )
}
for (const phase of ['cold', 'warm', 'matchCold', 'cumulative', 'warmMatch']) {
  const rule = REGRESSION[phase]
  const referenceWire = referencePhases[phase].wireBytes
  const limit = regressionLimit(referenceWire, rule)
  const delta = measured[phase].wireBytes - referenceWire
  check(
    `regression budget: ${labels[phase]} <= ${rule.label} (${fmtBytes(limit)})`,
    measured[phase].wireBytes <= limit,
    `${fmtBytes(measured[phase].wireBytes)} vs reference ${fmtBytes(referenceWire)} (${delta >= 0 ? '+' : ''}${delta.toLocaleString('en-US')} B), limit ${fmtBytes(limit)}`,
  )
}
check(
  `legacy baseline: cold menu reduction >= ${pct(MIN_REDUCTION_INITIAL)}`,
  initialReduction >= MIN_REDUCTION_INITIAL,
  `${pct(initialReduction)} (${fmtBytes(baseCold.wireBytes)} -> ${fmtBytes(cold.wireBytes)})`,
)
check(
  `legacy baseline: repeat menu reduction >= ${pct(MIN_REDUCTION_REPEAT)}`,
  repeatReduction >= MIN_REDUCTION_REPEAT,
  `${pct(repeatReduction)} (${fmtBytes(baseWarm.wireBytes)} -> ${fmtBytes(warm.wireBytes)})`,
)
check(
  'reported cumulative total matches its phases',
  current.totals?.coldToMatch?.wireBytes === undefined ||
    current.totals.coldToMatch.wireBytes === cumulative.wireBytes,
  current.totals?.coldToMatch
    ? `${current.totals.coldToMatch.wireBytes} B in report vs ${cumulative.wireBytes} B summed`
    : 'derived from cold + matchCold',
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
check(
  'warm match cycle makes no asset requests',
  warmMatch.requests.every((r) => !isAssetPath(r.path)),
  warmMatch.requests.map((r) => `${r.status} ${r.path}`).join(', '),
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
  !/data:image\/(jpeg|webp|avif|png)/i.test(shell),
  `${(shell.match(/data:image\/(jpeg|webp|avif|png)/gi) || []).length} inline raster matches`,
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
const plates = ['breakout.webp', 'horizon.avif', 'stand.avif', 'turf.avif', 'venues.avif']
const artFiles = plates.map((plate) =>
  assetFiles.find((file) => file.replace(/-[A-Za-z0-9_-]{8}\./, '.') === plate),
)
const fontFiles = assetFiles.filter((f) => f.endsWith('.woff2'))
check(
  'web build emits art and font files separately',
  artFiles.every(Boolean) && fontFiles.length >= 7,
  `${artFiles.filter(Boolean).length}/5 art plates, ${fontFiles.length} woff2 (at least 7 expected)`,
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
  // Match each embedded plate to the exact bytes shipped by the web build.
  const embedded = artFiles.filter((file) => {
    if (!file) return false
    const bytes = readFileSync(join(playDir, 'assets', file))
    return bytes.length > 0 && standalone.includes('data:image/' + file.split('.').pop() + ';base64,' + bytes.toString('base64'))
  })
  check(
    'standalone build inlines the art files and fonts',
    embedded.length === plates.length &&
      (standalone.match(/data:font\/woff2;base64,/g) || []).length >= 7,
    `${embedded.length}/5 matching art plates, ${(standalone.match(/data:font\/woff2;base64,/g) || []).length} woff2`,
  )
  check(
    'standalone build has no external script/stylesheet tags',
    !/<script[^>]+\bsrc=/.test(standalone) && !/<link[^>]+rel=["']stylesheet["']/.test(standalone),
    `${standalonePath} ${fmtBytes(statSync(standalonePath).size)}`,
  )
  check(
    'standalone build config disables pulse',
    existsSync('.env.standalone') && /^VITE_PULSE=0$/m.test(readFileSync('.env.standalone', 'utf8')),
    existsSync('.env.standalone') ? '.env.standalone VITE_PULSE=0' : 'missing .env.standalone',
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
    `cold ${fmtBytes(cold.wireBytes)} (-${pct(initialReduction)}), ` +
    `repeat ${fmtBytes(warm.wireBytes)} (-${pct(repeatReduction)}), ` +
    `match +${fmtBytes(matchCold.wireBytes)}, ` +
    `cumulative ${fmtBytes(cumulative.wireBytes)}, ` +
    `warmMatch ${fmtBytes(warmMatch.wireBytes)}`,
)
if (failed) process.exit(1)
