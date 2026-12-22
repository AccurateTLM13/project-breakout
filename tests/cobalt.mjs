// Exercise the offline game with an isolated profile, including the normal save path.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { chromium, _electron as electron } from 'playwright'

const exe = process.argv.slice(2).find(arg => arg.endsWith('.exe'))
const file = exe ? resolve(dirname(exe), 'resources/app/index.html') : 'dist/index.html'
const high = process.argv.includes('--high')
const dir = 'reports/cobalt/' + (exe ? 'windows-' : '') + (high ? 'high' : 'balanced')
mkdirSync(dir, { recursive: true })
if (exe) assert.ok(readFileSync(file).equals(readFileSync('dist/index.html')))
const env = { ...process.env }
delete env.NODE_OPTIONS
delete env.ELECTRON_RUN_AS_NODE
const desktop = exe && await electron.launch({
  executablePath: resolve(exe), env,
  args: [`--user-data-dir=${mkdtempSync(resolve(tmpdir(), 'breakout-cobalt-'))}`],
})
const browser = desktop ? null : await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = desktop ? await desktop.firstWindow()
  : await browser.newPage({ viewport: { width: 1440, height: 900 }, offline: true })
page.setDefaultTimeout(30000)
const errors = [], views = []
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)) })
page.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()) })
const click = name => page.getByRole('button', { name, exact: true }).first().click()
const key = k => page.keyboard.press(k)
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('breakout.circuit.v1')))
const live = () => page.waitForSelector('canvas[data-phase=live]')
const hud = text => page.locator('.marker-line > span').filter({ hasText: text }).waitFor()
const capture = async name => {
  await page.waitForTimeout(550)
  const view = await page.locator('canvas').first().evaluate(c => {
    const gl = c.getContext('webgl2')
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    return { error: gl.getError(), renderer: info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL), ...c.dataset }
  })
  assert.equal(view.error, 0)
  if (view.phase) assert.ok(+view.calls > 0 && +view.triangles > 0)
  views.push({ name, ...view })
  console.log(name, view.calls, view.triangles)
  await page.screenshot({ path: dir + '/' + name + '.jpg', quality: 96 })
}

try {
  if (!desktop) await page.goto(pathToFileURL(file).href)
  await page.waitForSelector('.front')
  await click('Look around')
  assert.equal(page.url(), pathToFileURL(file).href)
  if (desktop) assert.equal(await desktop.evaluate(({ app }) => app.isPackaged), true)
  if (high) {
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
  await click('Previous Marker')
  await page.locator('.kit-preview b').filter({ hasText: 'Cobalt ’05' }).waitFor()
  await capture('loadout')
  const rect = await page.locator('.kit-preview canvas').boundingBox()
  await page.mouse.move(rect.x + 125, rect.y + rect.height / 2)
  await page.mouse.down()
  await page.mouse.move(rect.x + 366, rect.y + rect.height / 2, { steps: 5 })
  await page.mouse.up()
  await capture('reverse')
  await click('Next Hopper')
  await capture('pulse')
  await click('Next Hopper')
  await capture('mini')
  await click('Next Hopper')
  await click('Equip')
  await key('Escape')
  await page.reload()
  await page.waitForSelector('.front')
  const gear = (await save()).gear
  assert.deepEqual(gear, { marker: 8, hopper: 0, color: 0, hand: 1, fireMode: 'auto' })
  await click('Shooting Range')
  await live()
  await hud('Cobalt ’05')
  await capture('range')
  await page.mouse.down({ button: 'right' })
  await capture('focus')
  await page.mouse.up({ button: 'right' })
  await page.keyboard.down('j')
  await page.waitForFunction(() => Number(document.querySelector('.kit-info b')?.textContent) < 160)
  await page.keyboard.up('j')
  await key('f')
  await page.getByText('LH', { exact: true }).waitFor()
  await capture('left')
  await key('r')
  await page.getByText('Reloading', { exact: true }).waitFor()
  await page.waitForFunction(() => document.querySelector('.kit-info b')?.textContent === '160')
  await key('[')
  await hud('Meridian P')
  await key(']')
  await hud('Cobalt ’05')
  for (const name of ['Angel', 'Mantis S1', 'Vanguard S1', 'WNG Speed5', 'Vector 10']) {
    await key(']')
    await hud(name)
  }
  for (const name of ['WNG Speed5', 'Vanguard S1', 'Mantis S1', 'Angel', 'Cobalt ’05']) {
    await key('[')
    await hud(name)
  }
  await capture('restored')
  await key('p')
  await click('Leave range')
  assert.deepEqual((await save()).gear, gear)
  await click('Quick Match')
  await click('Next Game')
  await page.getByText('Relay P', { exact: true }).waitFor()
  await click('Previous Game')
  await page.getByText('Cobalt ’05', { exact: true }).waitFor()
  await click('Previous Format')
  await click('Start match')
  await live()
  await hud('Cobalt ’05')
  await capture('match')
  await page.keyboard.down('j')
  await page.waitForFunction(() => Number(document.querySelector('.kit-info b')?.textContent) < 160)
  await page.keyboard.up('j')
  assert.deepEqual(errors, [])
  writeFileSync(dir + '/results.json', JSON.stringify({
    sha256: createHash('sha256').update(readFileSync(file)).digest('hex'), gear, views, errors,
  }, null, 2) + '\n')
} catch (e) {
  console.error(errors, (await page.locator('body').innerText()).slice(-700))
  await page.screenshot({ path: dir + '/failure.jpg' })
  throw e
} finally {
  await (desktop || browser).close()
}
