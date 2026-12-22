// Regression: an idle tab holding an older save must adopt another tab's
// newer career instead of overwriting it on its next edit.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'

const file = process.argv[2] || 'dist/index.html'
const url = pathToFileURL(file).href
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, offline: true })
const click = (page, label) => page.getByRole('button', { name: label, exact: true }).first().click()
const open = async () => {
  const page = await context.newPage()
  await page.goto(url)
  await page.waitForSelector('.front')
  if (await page.getByRole('button', { name: 'Look around', exact: true }).count())
    await click(page, 'Look around')
  await page.waitForSelector('.front')
  return page
}
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('breakout.circuit.v1')))
const rename = async (page, name) => {
  await click(page, 'My Team')
  await page.getByTitle('Edit callsign').click()
  await page.getByLabel('Callsign', { exact: true }).fill(name)
  await click(page, 'Save callsign')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.front')
}
try {
  const a = await open()
  await rename(a, 'Alpha')
  const b = await open()
  await rename(a, 'Beta')
  assert.equal((await stored(a)).name, 'Beta')
  // Any edit in the stale tab rewrites the whole save; it must carry Beta forward.
  await b.getByTitle('Mute').click()
  await b.waitForFunction(() => JSON.parse(localStorage.getItem('breakout.circuit.v1')).settings.muted)
  assert.equal((await stored(b)).name, 'Beta', 'stale tab overwrote the newer save')
  const c = await open()
  assert.equal((await stored(c)).name, 'Beta')
  await c.getByTitle('Unmute').waitFor()
  console.log('Two-tab save sync pass: stale tab kept Beta')
} finally {
  await browser.close()
}
