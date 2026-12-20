// Exercise the real modular build, including a cold load with an imported kit saved.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({
  configFile: false,
  build: { outDir: 'dist-web' },
  preview: { host: '127.0.0.1', port: 0 },
})
let browser
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const click = name => page.getByRole('button', { name, exact: true }).first().click()
  const slot = () => page.evaluate(() => JSON.parse(localStorage.getItem('breakout.circuit.v1')).gear.marker)
  let requests = 0
  await page.route('**/api/pulse', route => route.fulfill({ json: { ok: true, stored: false } }))
  await page.route('**/assets/importedMarker-*.js', route => {
    if (++requests === 1) return route.fulfill({ status: 503 })
    return route.continue()
  })
  await page.goto(server.resolvedUrls.local[0])
  await click('Look around')
  assert.equal(requests, 0)
  await click('Loadout')
  await click('Retry')
  await page.waitForSelector('.kit-preview canvas')
  assert.equal(requests, 2)
  for (let i = 0; i < 11; i++) await click('Next Marker')
  await page.locator('.kit-preview b').filter({ hasText: 'Vanguard S1' }).waitFor()
  await click('Equip')
  await page.waitForSelector('.front')
  assert.equal(await slot(), 11)
  await page.reload()
  await page.waitForSelector('.front')
  assert.equal(requests, 2)
  await click('Quick Match')
  await click('Start match')
  await page.waitForSelector('canvas[data-phase=live]', { timeout: 60000 })
  await page.locator('.marker-line > span').filter({ hasText: 'Vanguard S1' }).waitFor()
  assert.equal(requests, 3)
  assert.equal(await slot(), 11)
  assert.deepEqual(errors, [])
  console.log('Vanguard recovered from 503, equipped, persisted and loaded in a fresh match.')
} finally {
  await browser?.close()
  await server.close()
}
