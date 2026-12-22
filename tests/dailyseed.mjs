// Regression: the Daily Breakout fixture seed must be the same on every attempt
// of the same local day, so replays compare identical bot decisions.
import { isolatePointer } from './isolated-input.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'

const file = process.argv[2] || 'dist/index.html'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, offline: true })
await isolatePointer(page)
const click = (label) => page.getByRole('button', { name: label, exact: true }).first().click()
const enterDaily = async () => {
  await page.goto(pathToFileURL(file).href)
  await page.waitForSelector('.front')
  if (await page.getByRole('button', { name: 'Look around', exact: true }).count()) await click('Look around')
  await click('Daily Breakout')
  await page.waitForSelector('.setup-grid')
  await click("Play today's match")
  await page.waitForFunction(() => document.querySelector('canvas')?.dataset.seed)
  return page.evaluate(() => {
    const c = document.querySelector('canvas')
    return { seed: c.dataset.seed, phase: c.dataset.phase }
  })
}
try {
  await page.clock.setFixedTime(new Date(2026, 11, 19, 12))
  const first = await enterDaily()
  const second = await enterDaily()
  assert.equal(first.seed, second.seed, `daily seed changed between attempts (${first.seed} vs ${second.seed})`)
  await page.clock.setFixedTime(new Date(2026, 11, 20, 12))
  const next = await enterDaily()
  assert.notEqual(next.seed, first.seed, 'daily seed stayed fixed across days')
  console.log(`Daily seed stability pass: ${first.seed}`)
} finally {
  await browser.close()
}
