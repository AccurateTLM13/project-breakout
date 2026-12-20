import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, offline: true })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const click = name => page.getByRole('button', { name, exact: true }).first().click()
  const shot = name => page.screenshot({ path: 'reports/spillway/' + name + '.jpg', quality: 92 })
  mkdirSync('reports/spillway', { recursive: true })
  await page.goto(pathToFileURL('dist/index.html').href)
  await click('Look around')
  await click('Quick Match')
  await click('Next Field')
  await page.locator('.field-map[aria-label^="Spillway"]').waitFor()
  await click('Previous Format')
  await click('Flip layout')
  await page.getByText('Single point', { exact: true }).waitFor()
  await shot('setup')
  await click('Start match')
  await page.waitForSelector('canvas[data-phase=live]', { timeout: 60000 })
  await page.evaluate(() => {
    window.peak = { calls: 0, triangles: 0 }
    function sample() {
      const canvas = document.querySelector('canvas[data-phase=live]')
      if (!canvas) return
      window.peak.calls = Math.max(window.peak.calls, Number(canvas.dataset.calls))
      window.peak.triangles = Math.max(window.peak.triangles, Number(canvas.dataset.triangles))
      requestAnimationFrame(sample)
    }
    sample()
  })
  await page.waitForFunction(() => Number(document.querySelector('canvas[data-phase=live]')?.dataset.time) > 2)
  await shot('match')
  await page.waitForSelector('.result-body .reward', { timeout: 200000 })
  const stats = await page.evaluate(() => window.peak)
  console.log(stats)
  assert.ok(stats.calls > 0 && stats.calls <= 125)
  assert.ok(stats.triangles > 0 && stats.triangles <= 120000)
  await click('Main menu')
  await page.waitForSelector('.front')
  await page.reload()
  await page.waitForSelector('.front')
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('breakout.circuit.v1')))
  assert.equal(save.field, 1)
  assert.equal(save.games, 1)
  assert.deepEqual(errors, [])
  console.log('Spillway completed and persisted in slot 1')
} finally {
  await browser.close()
}
