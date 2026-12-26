import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import { catalog, type Asset } from './catalog'
import type { render } from './render'

const args = process.argv.slice(2)
const checkMarkers = args.includes('--check-markers')
const checkBunkers = args.includes('--check-bunkers')
const options = ['--check-markers', '--check-bunkers', '--glb', '--force', '--list']
const includeGLB = args.includes('--glb')
const output = 'out/art'
const seen = new Set<string>()
for (const { id } of catalog) {
  if (!/^[a-z0-9-]+$/.test(id) || seen.has(id)) throw Error('Invalid or duplicate art id ' + id)
  seen.add(id)
}
for (const arg of args) {
  if (!options.includes(arg) && !catalog.some(a => a.id === arg || a.group === arg))
    throw Error('Unknown asset or flag ' + arg + '. Run npm run art -- --list')
}
const filters = args.filter(arg => !options.includes(arg))
const selected = catalog.filter(a => !filters.length || filters.includes(a.id) || filters.includes(a.group))
if (args.includes('--list')) {
  for (const a of selected) console.log(a.group.padEnd(10), a.id)
  process.exit(0)
}

function hash(data: Buffer | string) {
  return createHash('sha256').update(data).digest('hex')
}
const hashes = new Map<string, string>()
function digest(path: string) {
  if (!hashes.has(path)) hashes.set(path, hash(readFileSync(path)))
  return hashes.get(path)!
}
const common = ['package-lock.json', 'tools/art/run.ts', 'tools/art/render.ts', 'tools/art/catalog.ts',
  'src/arena/model.ts', 'src/arena/surfaces.ts', 'src/arena/daylight.ts']
const key = (asset: Asset) => hash([asset.id, ...common.map(digest), ...asset.sources.map(digest)].join('|'))
const folder = (asset: Asset) => join(output, asset.id)
const images = ['hero.webp', 'front.webp', 'reverse.webp']
interface RecordData {
  key: string
  calls: number
  triangles: number
  files: Record<string, string>
}
function cached(asset: Asset): RecordData | undefined {
  const dir = folder(asset)
  const fingerprint = key(asset)
  try {
    const meta: RecordData = JSON.parse(readFileSync(join(dir, 'asset.json'), 'utf8'))
    if (meta.key !== fingerprint || !(meta.calls > 0 && meta.triangles > 0)) return
    const matches = (file: string) => meta.files[file] && existsSync(join(dir, file)) &&
      meta.files[file] === hash(readFileSync(join(dir, file)))
    if (!images.every(matches)) return
    const glb = asset.id + '.glb'
    if (!matches(glb)) delete meta.files[glb]
    return meta
  } catch {
    return undefined
  }
}

function save(path: string, data: Buffer | string) {
  const temp = path + '.' + process.pid + '.tmp'
  writeFileSync(temp, data)
  renameSync(temp, path)
}

const records = new Map(catalog.map(asset => [asset.id, cached(asset)]))
const pending = selected.filter(a => {
  const hit = records.get(a.id)
  return args.includes('--force') || !hit || (includeGLB && !hit.files[a.id + '.glb'])
})

if (pending.length || checkMarkers || checkBunkers) {
  // Windows sandbox profiles may have a separate LOCALAPPDATA. Reuse an existing install.
  const installed = join(homedir(), 'AppData', 'Local', 'ms-playwright')
  if (process.platform === 'win32' && existsSync(installed)) process.env.PLAYWRIGHT_BROWSERS_PATH ??= installed
  const { chromium } = await import('playwright')
  const server = await createServer({
    configFile: false, publicDir: false, logLevel: 'error', cacheDir: '.cache/art-vite',
    define: { __VALE6F__: JSON.stringify(process.env.VALE6F === '1') },
    server: { host: '127.0.0.1', port: 5193 },
    resolve: { alias: { 'virtual:media': join(process.cwd(), 'src/art/media.web.ts') } },
    optimizeDeps: { entries: ['tools/art/render.ts'] },
  })
  let browser
  try {
    await server.listen()
    browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
    const page = await browser.newPage()
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 500)) })
    // Load only the art module, with no game loop or saved player profile.
    const url = server.resolvedUrls!.local[0]
    await page.route('**/*', route => {
      const target = route.request().url()
      return target.startsWith(url) ? route.continue() : route.abort()
    })
    await page.goto(url + 'tools/art/index.html')
    if (checkMarkers) {
      const count = await page.evaluate(async module => (await import(module)).checkMarkers(), '/tools/art/checkMarkers.ts')
      if (errors.length) throw Error(errors.join('\n'))
      console.log(count, 'marker / hopper / finish combinations checked')
    }
    if (checkBunkers) {
      const count = await page.evaluate(async module => (await import(module)).checkBunkers(), '/tools/art/checkBunkers.ts')
      if (errors.length) throw Error(errors.join('\n'))
      console.log(count, 'bunkers checked across every layout and side')
    }
    for (const asset of pending) {
      const previous = records.get(asset.id)
      const glb = includeGLB || !!previous?.files[asset.id + '.glb']
      const result: Awaited<ReturnType<typeof render>> = await page.evaluate(async ({ id, glb, module }) => {
        const studio = await import(module)
        return studio.render(id, glb)
      }, { id: asset.id, glb, module: '/tools/art/render.ts' })
      if (errors.length) throw Error(errors.join('\n'))
      const dir = folder(asset)
      mkdirSync(dir, { recursive: true })
      const meta: RecordData = { key: key(asset), calls: result.calls, triangles: result.triangles, files: {} }
      for (const file of [...images, ...(glb ? [asset.id + '.glb'] : [])]) {
        const bytes = Buffer.from(result.files[file], 'base64')
        if (bytes.length < 100 || bytes.toString('ascii', 0, 4) !== (file.endsWith('.glb') ? 'glTF' : 'RIFF'))
          throw Error('Invalid render for ' + asset.id + '/' + file)
        save(join(dir, file), bytes)
        meta.files[file] = hash(bytes)
      }
      save(join(dir, 'asset.json'), JSON.stringify(meta, null, 2) + '\n')
      records.set(asset.id, meta)
      console.log(asset.id, meta.triangles, 'triangles,', meta.calls, 'draws' + (glb ? ', GLB checked' : ''))
    }
  } finally {
    await browser?.close()
    await server.close()
  }
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const cards = catalog.flatMap(({ id, name, group }) => {
  const meta = records.get(id)
  if (!meta) return []
  const glb = meta.files[id + '.glb'] ? `<a href="${id}/${id}.glb" download>Download GLB ↓</a>` : ''
  return [`<article><header><small>${escape(group)}</small><h2>${escape(name)}</h2>
    <span>${meta.triangles.toLocaleString('en-US')} triangles · ${meta.calls} draws</span>${glb}</header>
    <div>${images.map(file => `<a href="${id}/${file}"><img loading="lazy" alt="${escape(name)} ${file.split('.')[0]}" src="${id}/${file}"></a>`).join('')}</div></article>`]
})
save(join(output, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Breakout / Asset review</title>
<style>
body{background:#10141b;color:#eff2f8;margin:4vw;font:16px system-ui}
h1{font:italic 900 clamp(32px,5vw,76px)/1 Arial;margin:0 0 .5em;letter-spacing:-.055em}
header,div{display:flex;align-items:center;gap:1.5em}header{padding:1em 0;flex-wrap:wrap}
article{margin-bottom:3em}h2{margin:0;font-size:1.3em}a,small{color:#cef928}small{letter-spacing:.12em;text-transform:uppercase}
span{color:#b2becf;font-size:14px;margin-right:auto}div{gap:3px}div a{flex:1;min-width:0;background:#dde3ed}
img{display:block;width:100%;aspect-ratio:5/3}img:hover{filter:brightness(1.05)}
@media(max-width:640px){header{gap:10px}div{display:grid;grid-template-columns:1fr 1fr}div a:first-child{grid-column:1/-1}}
</style><body><small>Project Breakout / ${cards.length} assets</small><h1>Asset review</h1>${cards.join('')}</body></html>`)
console.log(`${pending.length} built · ${selected.length - pending.length} cached · ${output}/index.html`)
