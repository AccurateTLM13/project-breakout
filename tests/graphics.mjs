// Windows hardware smoke test. Use a disposable Edge profile, the offline build and UI controls.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const file = process.argv[2] || 'dist/index.html'
const output = process.argv[3] || 'reports/graphics'
mkdirSync(output, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu'] })
const viewport = { width: 1920, height: 1080 }
const errors = []
const report = { edge: browser.version(), viewport, file, sha256: createHash('sha256').update(readFileSync(file)).digest('hex'),
  seed: 8244, errors, samples: [] }
try {
  for (const [mode, step] of [['High', 1], ['Balanced', 0], ['Performance', -1]]) {
    const page = await browser.newPage({ viewport, offline: true })
    page.on('pageerror', e => errors.push(String(e)))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 500)) })
    page.on('request', r => { if (r.url().startsWith('http')) errors.push(r.url()) })
    await page.addInitScript(seed => {
      const random = crypto.getRandomValues.bind(crypto)
      crypto.getRandomValues = a => a instanceof Uint32Array && a.length === 1 ? a.fill(seed) : random(a)
    }, report.seed)
    const click = name => page.getByRole('button', { name, exact: true }).first().click()
    await page.goto(pathToFileURL(file).href)
    await page.waitForSelector('.front')
    await page.getByTitle('Settings').click()
    if (step) await click(step > 0 ? 'Next Rendering' : 'Previous Rendering')
    await page.getByLabel('Rendering: ' + mode, { exact: true }).waitFor()
    await click('Apply')
    await click('Quick Match')
    await click('Spectate')
    await page.waitForSelector('canvas[data-phase=ready]')
    const driver = await page.locator('canvas').evaluate(canvas => {
      const gl = canvas.getContext('webgl2')
      const debug = gl.getExtension('WEBGL_debug_renderer_info')
      return debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
    })
    assert.ok(driver && !/swiftshader|software|llvmpipe|basic render|warp/i.test(driver), String(driver))
    report.renderer = driver
    await page.waitForSelector('canvas[data-phase=live]')
    // No screenshot readbacks during timing. Measure presentation intervals, not GPU render time.
    const sample = await page.locator('canvas').evaluate(canvas => new Promise(resolve => {
      const intervals = []
      let calls = 0, triangles = 0, start = 0, last = 0, worst = 0, worstAtMs = 0
      function record(now) {
        if (!start) start = now
        if (last) {
          intervals.push(now - last)
          if (now - last > worst) {
            worst = now - last
            worstAtMs = Math.round(now - start)
          }
        }
        last = now
        calls = Math.max(calls, +canvas.dataset.calls)
        triangles = Math.max(triangles, +canvas.dataset.triangles)
        if (now - start < 6500 && canvas.dataset.phase === 'live') return requestAnimationFrame(record)
        intervals.sort((a, b) => a - b)
        const pct = p => +intervals[Math.floor(intervals.length * p)]?.toFixed(2)
        resolve({ width: canvas.width, height: canvas.height, buildMs: +canvas.dataset.build,
          frames: intervals.length, elapsedMs: Math.round(now - start),
          meanFps: +(1000 * intervals.length / (now - start)).toFixed(1), p50Ms: pct(.5), p95Ms: pct(.95),
          worstMs: +worst.toFixed(2), worstAtMs, calls, triangles, phase: canvas.dataset.phase, simSeconds: +canvas.dataset.time })
      }
      requestAnimationFrame(record)
    }))
    assert.ok(sample.frames > 20 && sample.elapsedMs >= 6000 && sample.simSeconds > 5)
    assert.ok(sample.triangles > 0 && sample.calls > 0)
    if (mode === 'High') assert.ok(sample.width >= 1920 && sample.height >= 1080)
    await page.screenshot({ path: output + '/' + mode + '.jpg', quality: 94 })
    console.log(mode, sample)
    report.samples.push({ mode, ...sample })
    await page.close()
    assert.deepEqual(errors, [])
  }
  writeFileSync(output + '/hardware.json', JSON.stringify(report, null, 2) + '\n')
  console.log(report.renderer)
} finally {
  await browser.close()
}
