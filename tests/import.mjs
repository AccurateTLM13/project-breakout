// Regression: a rejected career file must leave the current career untouched.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'

const file = process.argv[2] || 'dist/index.html'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, offline: true })
const click = (label) => page.getByRole('button', { name: label, exact: true }).first().click()
const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('breakout.circuit.v1')))
const notice = page.locator('.save-transfer + .hint')
const upload = (name, value) =>
  page.locator('input[type=file]').setInputFiles({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)),
  })
try {
  await page.goto(pathToFileURL(file).href)
  await page.waitForSelector('.front')
  if (await page.getByRole('button', { name: 'Look around', exact: true }).count()) await click('Look around')
  await click('My Team')
  await page.getByTitle('Edit callsign').click()
  await page.getByLabel('Callsign', { exact: true }).fill('Keeper')
  await click('Save callsign')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.front')
  const before = await stored()
  assert.equal(before.name, 'Keeper')
  await page.getByTitle('Settings').click()
  await page.waitForSelector('.save-transfer')

  await upload('broken.json', { ...before, xp: [-1, 0, 0, 0, 0] })
  await notice.filter({ hasText: 'not a Breakout career' }).waitFor()
  assert.deepEqual(await stored(), before, 'a rejected import replaced the career')

  const replacement = { ...before, name: 'Restored', gear: { ...before.gear, marker: 10 } }
  await upload('career.json', replacement)
  await notice.filter({ hasText: 'Career imported' }).waitFor()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('breakout.circuit.v1')).name === 'Restored')
  await page.reload()
  await page.waitForSelector('.front')
  assert.deepEqual(await stored(), replacement)
  console.log('Import guard pass: rejected file preserved the career, valid file imported')
} finally {
  await browser.close()
}
