// Exercise the shipped game offline through the same controls used by players.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const gpu = process.argv.includes('--gpu')
const browser = await chromium.launch(gpu
  ? { channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu'] }
  : { args: ['--enable-unsafe-swiftshader'] })
const dir = 'reports/studio' + (gpu ? '/high' : '/balanced')
mkdirSync(dir, { recursive: true })
const page = await browser.newPage({ viewport: gpu ? { width: 1600, height: 900 } : { width: 1280, height: 720 }, offline: true })
const errors = []
page.setDefaultTimeout(30000)
page.on('pageerror', e => errors.push(String(e)))
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 500)) })
page.on('request', r => { if (r.url().startsWith('http')) errors.push(r.url()) })
const click = name => page.getByRole('button', { name, exact: true }).first().click()
const key = k => page.keyboard.press(k)
const wait = selector => page.waitForSelector(selector)
const live = () => wait('canvas[data-phase=live]')
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('breakout.circuit.v1')))
const balls = n => page.waitForFunction(n => document.querySelector('.kit-info b')?.textContent === String(n), n)
const pump = () => page.locator('.reload').getByText(/Pump/).waitFor()
// The crosshair's container is a zero-size anchor, its four strokes are absolute.
const ready = () => wait('.cross[data-busy=false] b')
const shot = name => page.screenshot({ path: dir + '/' + name + '.jpg', quality: 94 })
const quit = async () => {
  await key('p')
  await click('Leave match')
  await click('Leave')
  await wait('.front')
}
const observations = []
const inspect = async name => {
  const state = await page.locator('canvas').evaluate(c => {
    const gl = c.getContext('webgl2')
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    return { renderer: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
      error: gl.getError(), ...c.dataset, kit: document.querySelector('.kit-info').innerText }
  })
  if (gpu) assert.doesNotMatch(state.renderer, /swiftshader|software|llvmpipe|basic render|warp/i)
  assert.equal(state.error, 0)
  observations.push({name, ...state})
  console.log(name, state.kit, state.calls, state.triangles)
  await shot(name)
}
try {
  await page.addInitScript(() => {
    const compressor = AudioContext.prototype.createDynamicsCompressor
    AudioContext.prototype.createDynamicsCompressor = function () {
      const output = compressor.call(this)
      const meter = this.createAnalyser()
      output.connect(meter)
      meter.fftSize = 4096
      const windowed = new Float32Array(meter.fftSize)
      window.level = () => {
        meter.getFloatTimeDomainData(windowed)
        return { state: this.state, peak: windowed.reduce((p, x) => Math.max(p, Math.abs(x)), 0) }
      }
      return output
    }
    const random = crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues = a => a instanceof Uint32Array && a.length === 1 ? a.fill(8119) : random(a)
    window.pad = { connected: true, mapping: 'standard', axes: [0,0,0,0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
    navigator.getGamepads = () => [window.pad]
  })
  await page.goto(pathToFileURL('dist/index.html').href)
  await wait('.front')
  await click('Look around')
  if (gpu) {
    await page.getByTitle('Settings').click()
    await click('Next Rendering')
    await click('Apply')
  }
  await click('My Team')
  await click('Loadout')
  for (const name of ['WNG Speed5', 'Vanguard S1', 'Mantis S1', 'Angel']) {
    await click('Previous Marker')
    await page.locator('.kit-preview b').filter({ hasText: name }).waitFor()
  }
  await click('Previous Marker') // Cobalt ’05
  await click('Previous Marker')
  await click('Ice')
  await page.waitForTimeout(540)
  await shot('meridian')
  await click('Previous Marker')
  await page.waitForTimeout(500)
  await shot('relay')
  await click('Equip')
  await key('Escape')
  await page.reload()
  await wait('.front')
  assert.equal((await save()).gear.marker, 6)
  await click('Practice')
  await click('Previous Field')
  await click('Start drill')
  await live()
  await page.waitForTimeout(1000)
  await inspect('timberline')
  const audio = await page.evaluate(() => window.level())
  console.log('Field audio', audio)
  assert.equal(audio.state, 'running')
  assert.ok(audio.peak > .0001 && audio.peak <= 1)
  await page.mouse.down()
  await pump()
  await page.waitForTimeout(830)
  await balls(159)
  await key('v')
  await ready()
  await balls(159)
  await page.mouse.up()
  await key('j')
  await balls(158)
  await pump()
  await page.mouse.click(540, 300, {button:'middle'})
  await ready()
  await page.evaluate(async () => {
    for (const i of [7, 15]) {
      window.pad.buttons[i].pressed = true
      for (let j = 0; j < 3; j++) await new Promise(requestAnimationFrame)
      window.pad.buttons[i].pressed = false
      for (let j = 0; j < 3; j++) await new Promise(requestAnimationFrame)
    }
  })
  await balls(157)
  await ready()
  await key('j')
  await balls(156)
  await quit()
  await click('Quick Match')
  for (let i = 0; i < 3; i++) await click('Next Field')
  await click('Next Game')
  await click('Next Game')
  await click('Next Marker')
  await click('Previous Format')
  await click('Flip layout')
  await page.waitForTimeout(350)
  await shot('setup')
  assert.equal(await page.locator('.setup-grid').evaluate(e => e.scrollHeight > e.clientHeight + 1), false)
  await click('Start match')
  await live()
  await balls(10)
  await page.waitForTimeout(930)
  await inspect('switchyard')
  await key('j')
  await balls(9)
  await pump()
  await key('r')
  await shot('pump')
  await key('v')
  await ready()
  await key('j')
  await balls(8)
  assert.equal((await save()).gear.marker, 6)
  await page.waitForSelector('.result-body', { timeout: 160000 })
  await page.waitForTimeout(530)
  await shot('result')
  const beforeReplay = await save()
  assert.equal(beforeReplay.games, 1)
  await click('Replay point')
  await wait('.replay-console')
  await page.waitForTimeout(730)
  await click('Pause replay')
  await wait('[aria-label="Play replay"]')
  await shot('replay')
  await click('Replay speed')
  assert.equal(await page.getByLabel('Replay speed').innerText(), '0.25×')
  const timeline = page.getByLabel('Replay timeline')
  await timeline.fill('1.5')
  await page.waitForFunction(() => document.querySelector('.replay-track time')?.innerText === '0:01.5')
  await click('Replay camera')
  await page.waitForTimeout(410)
  await shot('replay-field')
  await click('Switch player')
  await click('Replay camera')
  await page.waitForTimeout(400)
  await shot('replay-overhead')
  const labels = page.locator('.replay-dot')
  const separate = await labels.evaluateAll(nodes => {
    const boxes = nodes.map(n => n.getBoundingClientRect())
    return boxes.length === 10 && boxes.every((a,i) => boxes.every((b,j) => i === j ||
      Math.hypot(a.x - b.x, a.y - b.y) >= a.width - 1))
  })
  assert.ok(separate, 'player labels overlap during the opening run')
  await labels.first().click()
  await page.waitForFunction(() => document.querySelector('[aria-label="Replay camera"]')?.textContent === 'Player view')
  await page.waitForSelector('.replay-dot', {state:'detached'})
  await click('Previous highlight')
  await wait('[aria-label="Pause replay"]')
  await click('Next highlight')
  await key('Escape')
  await wait('.result-body')
  assert.deepEqual(await save(), beforeReplay)
  await click('Play again')
  await click('Next Field')
  await click('Next Game')
  await click('Next Marker')
  await click('Start match')
  // Begin the held input during count-in so the first live tick is deterministic.
  // Screenshot readback time varies by device and used to shift the whole encounter.
  await wait('canvas[data-phase=ready]')
  await balls(30)
  await page.keyboard.down('j')
  await live()
  await page.waitForTimeout(1040)
  await inspect('high-desert')
  await balls(0)
  await page.keyboard.up('j')
  await key('r')
  await page.locator('.reload').getByText(/Out of paint/).waitFor()
  await quit()
  await page.reload()
  await wait('.front')
  const saved = await save()
  assert.equal(saved.field, 4)
  assert.equal(saved.gear.marker, 6)
  assert.equal(saved.games, 1)
  assert.deepEqual(errors, [])
  const sha256 = createHash('sha256').update(readFileSync('dist/index.html')).digest('hex')
  writeFileSync(dir + '/results.json', JSON.stringify({sha256, errors, audio, observations}, null, 2))
  console.log('Pump, limited paint, manual inputs, audio, replay, point result, save and all new venues passed')
} catch (e) {
  console.log(errors, (await page.locator('body').innerText()).slice(-600))
  await shot('failed')
  throw e
} finally {
  await browser.close()
}
