import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'

// Headless driver for the sculpting silhouette. Writes out/shape/wng-side.png.
const installed = join(homedir(), 'AppData', 'Local', 'ms-playwright')
if (process.platform === 'win32') process.env.PLAYWRIGHT_BROWSERS_PATH ??= installed
const { chromium } = await import('playwright')
const server = await createServer({
  configFile: false, publicDir: false, logLevel: 'error', cacheDir: '.cache/art-vite',
  server: { host: '127.0.0.1', port: 5194 },
  resolve: { alias: { 'virtual:media': join(process.cwd(), 'src/art/media.web.ts') } },
  optimizeDeps: { entries: ['tools/art/sculptProfile.ts'] },
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage()
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 500)) })
  const url = server.resolvedUrls!.local[0]
  await page.goto(url + 'tools/art/index.html')
  const shot: { png: string, box: { min: number[], max: number[] }, frustum: any } =
    await page.evaluate(async module => {
      const profile = await import(module)
      return profile.silhouette()
    }, '/tools/art/sculptProfile.ts')
  const shot3q: { png: string } = await page.evaluate(async module => {
    const profile = await import(module)
    return profile.threeQuarter()
  }, '/tools/art/sculptProfile.ts')
  if (errors.length) throw Error(errors.join('\n'))
  const { png: data, box, frustum } = shot
  // px per model unit on each axis: a side-view column is a unit of z, a row a unit of y.
  const sx = frustum.width / (frustum.right - frustum.left)
  const mm = (v: number) => (v / 0.0016).toFixed(1)
  console.log('model box', box.min.map(mm).join(','), '→', box.max.map(mm).join(','),
    `| ${(sx * 0.0016).toFixed(3)} px/unit (rig y span ${((box.max[1] - box.min[1]) / 0.0016).toFixed(1)}`
    + `, z span ${((box.max[2] - box.min[2]) / 0.0016).toFixed(1)})`)
  const bytes = Buffer.from(data, 'base64')
  if (bytes.length < 1000 || bytes.toString('ascii', 1, 4) !== 'PNG') throw Error('Invalid silhouette render')
  mkdirSync('out/shape', { recursive: true })
  writeFileSync('out/shape/wng-side.png', bytes)
  console.log('wrote out/shape/wng-side.png', bytes.length, 'bytes')
  const bytes3q = Buffer.from(shot3q.png, 'base64')
  if (bytes3q.length < 1000 || bytes3q.toString('ascii', 1, 4) !== 'PNG') throw Error('Invalid 3/4 render')
  writeFileSync('out/shape/wng-3q.png', bytes3q)
  console.log('wrote out/shape/wng-3q.png', bytes3q.length, 'bytes')
} finally {
  await browser?.close()
  await server.close()
}
