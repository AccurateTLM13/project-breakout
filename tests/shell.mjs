import { _electron as electron } from 'playwright'
import { dirname, resolve } from 'node:path'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'

const packaged = process.argv.includes('--packaged')
const executablePath = process.argv[2]
if (!executablePath) throw new Error('Supply a runtime path or the extracted game executable with --packaged')
const env = { ...process.env }
delete env.NODE_OPTIONS
delete env.ELECTRON_RUN_AS_NODE
const profile = mkdtempSync(resolve(tmpdir(), 'breakout-smoke-'))
const errors = []
// The CI host has no graphical seat or working Chromium user namespace.
// These are test harness flags only, not part of desktop/main.cjs.
const client = await electron.launch({
  executablePath,
  env,
  timeout: 35000,
  args: packaged ? [`--user-data-dir=${profile}`] : [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--enable-unsafe-swiftshader',
    `--user-data-dir=${profile}`,
    resolve('out/app'),
  ],
})
try {
  const page = await client.firstWindow()
  page.setDefaultTimeout(26000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 100))
  })
  await page.waitForSelector('.front')
  const meta = await client.evaluate(({ app }) => ({
    name: app.getName(),
    platform: process.platform,
    version: app.getVersion(),
    engine: process.versions.electron,
    packaged: app.isPackaged,
  }))
  console.log('Desktop start', meta)
  const click = name => page.getByRole('button', { name, exact: true }).first().click()
  if (packaged) {
    assert.equal(meta.packaged, true)
    assert.equal(meta.platform, 'win32')
    assert.ok(page.url().endsWith('/resources/app/index.html'))
  }
  await page.keyboard.press('Enter')
  await page.waitForSelector('.setup-grid')
  if (packaged) {
    await click('Previous Format')
    await click('Next Game')
    await click('Next Game')
    await click('Start match')
  } else
    await page.keyboard.press('Enter')
  await page.waitForSelector('canvas[data-phase=live]')
  await page.keyboard.down('j')
  await page.waitForTimeout(810)
  await page.keyboard.up('j')
  await page.waitForFunction(max => Number(document.querySelector('.kit-info b')?.innerText) < max, packaged ? 10 : 160)
  const balls = await page.locator('.kit-info b').innerText()
  const lock = await page.evaluate(() => Boolean(document.pointerLockElement))
  await page.keyboard.press('p')
  await page.waitForSelector('.pause-options')
  const isolated = await page.evaluate(() => typeof require === 'undefined' && typeof process === 'undefined')
  assert.ok(isolated)
  if (packaged) {
    await click('Resume')
    await page.waitForSelector('.result-body', { timeout: 150000 })
    await click('Replay point')
    await page.waitForSelector('.replay-console')
    await click('Replay camera')
    await click('Replay camera')
    await page.waitForSelector('.replay-dot')
    await page.keyboard.press('Escape')
    await click('Main menu')
    await page.waitForSelector('.front')
    const games = await page.evaluate(() => JSON.parse(localStorage.getItem('breakout.circuit.v1')).games)
    assert.equal(games, 1)
    Object.assign(meta, { games, replay: true })
  }
  assert.deepEqual(errors, [])
  console.log('Desktop smoke: live, paint, pause', balls, lock, isolated)
  mkdirSync('reports/studio', { recursive: true })
  writeFileSync(
    packaged ? 'reports/studio/windows.json' : 'reports/desktop.json',
    JSON.stringify({ ...meta, balls, lock, isolated, errors }, null, 2) + '\n',
  )
} catch (e) {
  console.error(errors)
  throw e
} finally {
  await client.close()
  assert.equal(dirname(profile), resolve(tmpdir()))
  rmSync(profile, { recursive: true, force: true, maxRetries: 3 })
}
