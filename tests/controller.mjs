import { isolatePointer } from './isolated-input.mjs'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1100, height: 660 }, offline: true })
await isolatePointer(page)
page.setDefaultTimeout(17000)
const failures = []
page.on('pageerror', (e) => failures.push(String(e)))
page.on('console', (m) => {
  if (m.type() === 'error') failures.push(m.text().slice(0, 400))
})
const press = async (i, frames = 3) =>
  page.evaluate(
    async ([i, n]) => {
      window.gp.buttons[i].pressed = true
      for (let j = 0; j < n; j++) await new Promise(requestAnimationFrame)
      window.gp.buttons[i].pressed = false
      for (let j = 0; j < 2; j++) await new Promise(requestAnimationFrame)
    },
    [i, frames],
  )
const wait = (selector) => page.waitForSelector(selector)
const snap = (label) => page.screenshot({ path: `reports/screens/${label}.jpg`, quality: 89 })
const expected = async (text) =>
  page.waitForFunction((str) => document.body.innerText.toUpperCase().includes(str), text)
mkdirSync('reports/screens', { recursive: true })
try {
  await page.addInitScript(() => {
    // Headless Chromium on Windows reports maxTouchPoints=10 even with a mouse;
    // this suite models a desktop keyboard/mouse + synthetic gamepad host.
    Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 0 })
    window.gp = {
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    }
    navigator.getGamepads = () => [window.gp]
  })
  await page.goto(pathToFileURL('dist/index.html').href)
  await wait('.front')
  await press(1) // Dismiss the first-run briefing using the pad.
  await page.waitForTimeout(700)
  await press(8)
  await wait('.key-table')
  await press(1)
  await wait('.front')
  await press(12) // Shooting Range
  await press(12)
  await press(0)
  await expected('START DRILL')
  await press(12) // Marker
  for (const name of ['WNG SPEED5', 'VANGUARD S1', 'MANTIS S1', 'ANGEL', 'COBALT ’05']) {
    await press(14)
    await expected(name)
  }
  await press(13)
  await press(0)
  await wait('canvas[data-phase=live]')
  await expected('COBALT ’05')
  await press(3)
  await expected('LH')
  await page.evaluate(() => {
    window.gp.axes = [0.55, -0.7, 0.3, 0.14]
  })
  await press(7, 6)
  await page.evaluate(() => {
    window.gp.axes = [0, 0, 0, 0]
  })
  const lowered = Number(await page.locator('.kit-info b').innerText())
  assert.ok(lowered < 160)
  await press(2, 2)
  await page.waitForFunction(() => document.querySelector('.kit-info b')?.innerText === '160')
  await press(9)
  await wait('.pause-options')
  await press(13)
  await press(13)
  await press(13)
  await press(0)
  await expected('LEAVE MATCH?')
  await press(13)
  await press(0)
  await wait('.front')
  await press(0)
  await expected('START MATCH')
  await press(13)
  await press(0)
  await expected('SPECTATING')
  await press(14)
  await expected('FIELD VIEW')
  await snap('broadcast')
  await press(15)
  await page.waitForFunction(() => !document.body.innerText.includes('FIELD VIEW'))
  assert.deepEqual(failures, [])
  const result = {
    synthetic: true,
    errors: failures,
    ballsAfterFire: lowered,
    checked: [
      'menu navigation',
      'guide',
      'practice with Cobalt ’05',
      'switch hand',
      'fire',
      'reload',
      'pause',
      'leave confirmation',
      'spectator',
      'overhead',
      'camera cycle',
    ],
  }
  writeFileSync('reports/controller.json', JSON.stringify(result, null, 2) + '\n')
  console.log('Standard mapping passed', result)
} catch (e) {
  console.error(failures, await page.locator('body').innerText())
  await snap('controller-fail')
  throw e
} finally {
  await browser.close()
}
