// Black-box player journey on the shipped file. Catalog imports supply expected
// labels and timings, never references into the running game.
import { isolatePointer } from './isolated-input.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { LOADERS, MARKERS } from '../src/sim/content.ts'
import { SAVE_KEY } from '../src/sim/career.ts'
import { feedback } from '../src/markerFeedback.ts'

const file = 'dist/index.html'
const hash = () => createHash('sha256').update(readFileSync(file)).digest('hex')
const high = process.argv.includes('--gpu')
const balancedGPU = process.argv.includes('--gpu-balanced')
assert.ok(!(high && balancedGPU), 'Choose one accelerated preset')
const hardware = high || balancedGPU
const output = high ? 'out/marker-play-high' : balancedGPU ? 'out/marker-play-balanced' : 'out/marker-play'
const filename = high ? 'high' : balancedGPU ? 'balanced' : 'playtest'
mkdirSync(output, { recursive: true })
const browser = await chromium.launch(hardware
  ? { channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu'] }
  : { args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, offline: true })
await isolatePointer(page)
page.setDefaultTimeout(30000)
const errors = []
const report = { sha256: hash(), preset: high ? 'High' : 'Balanced', chromium: browser.version(), seed: 8119, range: [], matches: [], errors }
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)) })
page.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()) })
const click = name => page.getByRole('button', { name, exact: true }).first().click()
const key = k => page.keyboard.press(k)
const wait = selector => page.waitForSelector(selector)
const save = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY)
const capture = name => page.screenshot({ path: output + '/' + name + '.jpg', quality: 91 })
const hud = name => page.locator('.marker-line > span').filter({ hasText: name }).waitFor()
const ammo = n => page.waitForFunction(n => document.querySelector('.kit-info b')?.textContent === String(n), n)
const frames = async (n = 3) => page.evaluate(async n => {
  for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame)
}, n)
async function inspect() {
  const data = await page.locator('canvas').first().evaluate(c => {
    const gl = c.getContext('webgl2')
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return { gl: gl.getError(), lost: gl.isContextLost(), renderer: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
      calls: Number(c.dataset.calls), triangles: Number(c.dataset.triangles), phase: c.dataset.phase }
  })
  assert.equal(data.gl, 0)
  assert.equal(data.lost, false)
  if (data.phase) {
    assert.equal(data.phase, 'live')
    assert.ok(data.calls > 0 && data.triangles > 0)
  }
  if (hardware) {
    assert.ok(data.renderer)
    assert.doesNotMatch(data.renderer, /swiftshader|software|llvmpipe|basic render|warp/i)
  }
  report.renderer ??= data.renderer
  assert.deepEqual(errors, [])
  return { calls: data.calls, triangles: data.triangles }
}
try {
  await page.addInitScript(seed => {
    const random = crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues = a => a instanceof Uint32Array && a.length === 1 ? a.fill(seed) : random(a)
    // Observe actual scheduled oscillator frequencies and the post-limiter signal.
    // Background crowd noise by itself must not count as a successful shot.
    window.tones = []
    const oscillator = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function () {
      const o = oscillator.call(this)
      const set = o.frequency.setValueAtTime.bind(o.frequency)
      o.frequency.setValueAtTime = (value, time) => {
        if (o.type === 'triangle') window.tones.push(value)
        return set(value, time)
      }
      return o
    }
    const compressor = AudioContext.prototype.createDynamicsCompressor
    AudioContext.prototype.createDynamicsCompressor = function () {
      const out = compressor.call(this), meter = this.createAnalyser()
      out.connect(meter)
      meter.fftSize = 16384
      const samples = new Float32Array(meter.fftSize)
      window.audio = () => {
        meter.getFloatTimeDomainData(samples)
        return { state: this.state, tones: window.tones, peak: samples.reduce((m, s) => Math.max(m, Math.abs(s)), 0) }
      }
      return out
    }
  }, report.seed)
  await page.goto(pathToFileURL(file).href)
  await click('Look around')
  if (high) {
    await page.getByTitle('Settings').click()
    await click('Next Rendering')
    await click('Apply')
  }
  assert.equal((await save()).settings.quality, high ? 2 : 1)
  await click('Shooting Range')
  await wait('canvas[data-phase=live]')
  for (const [i, { name, pump }] of MARKERS.entries()) {
    if (i) await key(']')
    await hud(name)
    await ammo(160)
    await frames()
    await capture(i + '-right')
    await page.mouse.down({ button: 'right' })
    await page.waitForTimeout(350)
    await capture(i + '-focus')
    await page.mouse.up({ button: 'right' })
    await page.evaluate(() => { window.tones.length = 0 })
    await page.keyboard.down('j')
    await page.waitForFunction(() => Number(document.querySelector('.kit-info b')?.textContent) < 160)
    await page.waitForTimeout(180)
    await page.keyboard.up('j')
    const audio = await page.evaluate(() => window.audio())
    const clickHz = feedback[i].sound[0] * 4
    assert.equal(audio.state, 'running')
    assert.ok(audio.tones.includes(clickHz), name + ' missing shot tone ' + JSON.stringify(audio.tones))
    assert.ok(audio.peak > .001 && audio.peak <= 1)
    const remaining = Number(await page.locator('.kit-info b').innerText())
    if (pump) {
      assert.equal(remaining, 159)
      await wait('.cross[data-busy=true] b')
      await key('v')
      await wait('.cross[data-busy=false] b')
      await key('j')
      await ammo(158)
      await key('v')
      await wait('.cross[data-busy=false] b')
    } else assert.ok(remaining <= 158, name + ' expected sustained fire')
    await key('f')
    await page.getByText('LH', { exact: true }).waitFor()
    await page.waitForTimeout(350)
    await capture(i + '-left')
    const stats = await inspect()
    await key('r')
    await page.getByText('Reloading', { exact: true }).waitFor()
    await page.waitForTimeout(450)
    await capture(i + '-reload')
    await ammo(160)
    await key('f')
    await page.getByText('RH', { exact: true }).waitFor()
    await key('n')
    await wait('.cross[data-busy=false] b')
    report.range.push({ name, remaining, clickHz, peak: audio.peak, ...stats })
    console.log('Range', name, remaining, clickHz, audio.peak)
  }
  await key(']')
  await hud(MARKERS[0].name)
  await key('p')
  await click('Leave range')
  await wait('.front')
  assert.equal((await save()).gear.marker, 0)

  for (const [i, { name, pump }] of MARKERS.entries()) {
    await click('Loadout')
    if (i) {
      await click('Next Marker')
      await click('Next Hopper')
    }
    const color = i % 4, hopper = i % LOADERS.length
    await click(['Acid', 'Ice', 'Ember', 'Frost'][color])
    await page.locator('.kit-preview b').filter({ hasText: name }).waitFor()
    await frames()
    await inspect()
    await capture(i + '-loadout')
    await click('Equip')
    await wait('.front')
    await page.reload()
    await wait('.front')
    const gear = (await save()).gear
    assert.deepEqual(gear, { marker: i, hopper, color, hand: 1, fireMode: 'auto' })
    await click('Quick Match')
    if (!i) await click('Previous Format')
    await page.getByText('Single point', { exact: true }).waitFor()
    await page.getByText(name, { exact: true }).first().waitFor()
    await click('Start match')
    await wait('canvas[data-phase=ready]')
    await page.locator('canvas').evaluate(canvas => {
      const peak = window.peak = { calls: 0, triangles: 0, frames: 0 }
      function sample() {
        if (!canvas.isConnected || document.querySelector('.result-body')) return
        if (canvas.dataset.phase === 'live') {
          peak.calls = Math.max(peak.calls, Number(canvas.dataset.calls))
          peak.triangles = Math.max(peak.triangles, Number(canvas.dataset.triangles))
          peak.frames++
        }
        requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    })
    await wait('canvas[data-phase=live]')
    await hud(name)
    await page.keyboard.down('j')
    await page.waitForFunction(n => Number(document.querySelector('.kit-info b')?.textContent) < n, LOADERS[hopper].size)
    await page.keyboard.up('j')
    if (pump) await key('v')
    await page.keyboard.down('d')
    await page.waitForTimeout(300)
    await page.keyboard.up('d')
    const stats = await inspect()
    await capture(i + '-match')
    await page.waitForSelector('.result-body .reward', { timeout: 200000 })
    const result = await page.locator('.result-body').innerText()
    const peak = await page.evaluate(() => window.peak)
    assert.ok(peak.frames > 0 && peak.calls > 0 && peak.triangles > 0)
    // The original tournament gate runs under SwiftShader. Its Balanced
    // preference is capped to Performance. Collect both GPU presets separately.
    if (!hardware) assert.ok(peak.calls <= 125 && peak.triangles <= 120000, name + ' ' + JSON.stringify(peak))
    await capture(i + '-result')
    await click('Main menu')
    await wait('.front')
    const saved = await save()
    assert.equal(saved.games, i + 1)
    assert.deepEqual(saved.gear, gear)
    assert.deepEqual(errors, [])
    report.matches.push({ name, hopper: LOADERS[hopper].name, color, ...stats, peak, games: saved.games,
      result: result.split('\n').slice(0, 2).join(' ') })
    console.log('Quick Match', name, saved.games, peak)
    writeFileSync(output + '/progress.json', JSON.stringify(report, null, 2))
  }
  await page.reload()
  await wait('.front')
  assert.equal((await save()).games, MARKERS.length)
  assert.equal(hash(), report.sha256)
  assert.deepEqual(errors, [])
  mkdirSync('reports/markers', { recursive: true })
  writeFileSync('reports/markers/' + filename + '.json', JSON.stringify(report, null, 2) + '\n')
  console.log('Offline marker pass', report.sha256)
} catch (error) {
  console.error(errors, (await page.locator('body').innerText()).slice(-800))
  await capture('failure')
  throw error
} finally {
  await browser.close()
}
