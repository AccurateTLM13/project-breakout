import { isolatePointer } from './isolated-input.mjs'
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { join } from 'node:path'

// Exercise the shipped harness, including the browser download, in a clean profile.
export async function checkCapture(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  await isolatePointer(context)
  try {
    for (const mode of ['auto', 'manual']) {
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', e => errors.push(e.message))
      page.on('console', m => { if (m.text().startsWith('[capture]')) console.log(m.text()) })
      const auto = mode === 'auto'
      if (auto) {
        // Simulate the unresolved resume promise seen under browser autoplay policies.
        await page.addInitScript(() => {
          AudioContext.prototype.resume = function () {
            void this.suspend()
            return new Promise(() => {})
          }
        })
      }
      await page.goto(origin + '/capture.html?seconds=10&mbps=4&record=' + Number(auto))
      const game = page.frameLocator('#game')
      if (auto) {
        await page.getByText(/Choose your telemetry preference/).waitFor()
        assert.ok(await page.locator('#rec').isDisabled())
        await game.getByRole('button', { name: 'Play without sharing' }).click()
      } else {
        await game.getByRole('button', { name: /Quick Match/i }).first().click()
        await game.getByRole('button', { name: /Spectate/i }).waitFor()
        await page.locator('#rec').click()
      }
      const download = page.waitForEvent('download', { timeout: 90000 })
      const [file] = await Promise.all([
        download,
        page.waitForFunction(() => window.__captureResult.done, null, { timeout: 90000 }),
      ])
      const result = await page.evaluate(() => window.__captureResult)
      assert.equal(file.suggestedFilename(), result.filename)
      assert.equal(statSync(await file.path()).size, result.size)
      assert.ok(result.size > 10000 && result.duration >= 9, JSON.stringify(result))
      assert.equal(result.reason, 'time-cap')
      assert.equal(result.audio, !auto, JSON.stringify(result))
      assert.deepEqual(errors, [])
      if (process.env.CAPTURE_TEST_DIR) await file.saveAs(join(process.env.CAPTURE_TEST_DIR, mode + '.webm'))
      await page.close()
    }
  } finally {
    await context.close()
  }
}
