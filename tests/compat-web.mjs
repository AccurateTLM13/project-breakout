// Serve independently built web artifacts under a single disposable origin.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { isolatePointer } from './isolated-input.mjs'

const root = process.env.COMPAT_ROOT || 'out/compat'
const server = await preview({ configFile: false, build: { outDir: root }, preview: { host: '127.0.0.1', port: 0 } })
const origin = server.resolvedUrls.local[0]
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const key = 'breakout.circuit.v1'
async function run(label, test) {
  if (process.argv[2] && !label.includes(process.argv[2])) return
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  await isolatePointer(ctx)
  const p = await ctx.newPage(), errors = [], assets = []
  p.setDefaultTimeout(20000)
  p.on('pageerror', e => errors.push(e.message))
  p.on('request', r => { if (r.url().startsWith(origin)) assets.push(r.url().slice(origin.length)) })
  await ctx.route('**/api/pulse', route => route.fulfill({ json: { ok: true, stored: false } }))
  const button = name => p.getByRole('button', { name, exact: true }).first()
  const click = name => button(name).click()
  const home = async v => {
    await p.goto(origin + v + '/')
    await p.waitForSelector('.front')
    if (await button('Look around').count()) await click('Look around')
  }
  const raw = () => p.evaluate(k => localStorage.getItem(k), key)
  const save = async () => JSON.parse(await raw())
  const live = async () => {
    await p.waitForSelector('canvas[data-phase=live]')
    assert.ok(await p.evaluate(() => !document.pointerLockElement && !Element.prototype.requestPointerLock))
  }
  try {
    await test({ p, ctx, home, raw, save, live, click, button, assets })
    assert.deepEqual(errors, [])
    assert.deepEqual(assets.filter(s => /^stock\/assets\/(Vale-|vale-|athlete-|kinematics-|distance-)|^stock\/.*\.(glb|vpk)/.test(s)), [])
    console.log('PASS', label)
  } catch (err) {
    console.error('FAIL', label, err.message.slice(0, 500), errors, (await p.locator('body').innerText()).slice(0, 220))
    process.exitCode = 1
  } finally { await ctx.close() }
}

async function upload(p, value) {
  await p.locator('input[type=file]').setInputFiles({
    name: 'disposable.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value)),
  })
}

try {
  for (const v of ['stock', 'vale']) {
    await run(v + ' invalid storage', async ({ p, home, raw }) => {
      await home(v)
      const valid = await raw()
      const broken = '{"version":1,"name":"Recoverable"'
      await p.evaluate(([k, text]) => localStorage.setItem(k, text), [key, broken])
      await p.reload()
      await p.waitForSelector('.front')
      await p.getByTitle('Mute').click()
      await p.getByTitle('Unmute').waitFor()
      assert.equal(await raw(), broken)
      await p.getByTitle('Settings').click()
      await upload(p, JSON.parse(valid))
      await p.getByText(/Career imported/).waitFor()
      assert.deepEqual(JSON.parse(await raw()), JSON.parse(valid))
    })
    await run(v + ' in-match invalid storage recovery', async ({ p, home, raw, click, live }) => {
      await home(v)
      const valid = JSON.parse(await raw())
      valid.name = 'Restored'
      const broken = '{"version":1,"name":"Corrupt"'
      await p.evaluate(([k, text]) => localStorage.setItem(k, text), [key, broken])
      await p.reload()
      await p.waitForSelector('.front')
      await click('Shooting Range')
      await live()
      await p.keyboard.press('p')
      await click('Settings')
      await upload(p, valid)
      await p.getByText(/Career imported/).waitFor()
      assert.deepEqual(JSON.parse(await raw()), valid)
    })
    await run(v + ' invalid cup import', async ({ p, home, save }) => {
      await home(v)
      const before = await save()
      await p.getByTitle('Settings').click()
      await upload(p, { ...before, name: 'Bad', results: [{ a: 0, b: 0, score: [2,2] }, { a: 0, b: 0, score: [0,0] }] })
      await p.locator('.save-transfer + .hint').filter({ hasText: /career/i }).waitFor()
      assert.deepEqual(await save(), before)
    })
    await run(v + ' tournament restart', async ({ p, home, click, live, save, button }) => {
      await p.addInitScript(() => {
        const next = crypto.getRandomValues.bind(crypto)
        crypto.getRandomValues = a => a instanceof Uint32Array && a.length === 1 ? a.fill(8119) : next(a)
      })
      await home(v)
      const before = await save()
      await click('Tournament')
      await click('Plan match')
      await click('Start match')
      for (let point=1; point<=3; point++) {
        await live()
        await p.waitForSelector('.result-body', {timeout:240000})
        if (await button('Standings').count()) break
        assert.deepEqual(await save(), before)
        await click('Next point')
      }
      await click('Standings')
      const after = await save()
      assert.equal(after.results.length, 2)
      assert.equal(after.games, 1)
      assert.ok(after.xp[0] > before.xp[0])
      for (const target of [v, v === 'vale' ? 'stock' : 'vale', v]) {
        await home(target)
        await click('Tournament')
        await p.waitForSelector('.league')
        assert.match(await p.locator('.interior').innerText(), /QUALIFIER 2/i)
        assert.deepEqual(await save(), after)
      }
      console.log(v, JSON.stringify(after))
    })
    await run(v + ' storage denial', async ({ p, home, save }) => {
      await home(v)
      const before = await save()
      await p.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Full','QuotaExceededError') } })
      await p.getByTitle('Mute').click()
      await p.getByText(/Storage unavailable/).waitFor()
      assert.deepEqual(await save(), before)
      await home(v)
      assert.deepEqual(await save(), before)
    })
    await run(v + ' capture', async ({ p, save }) => {
      const q = '?capture=1&seed=8119&marker=12&cam=orbit'
      await p.goto(origin + v + '/' + q)
      await p.waitForSelector('.front')
      assert.equal(await p.locator('.capture').count(), 0)
      await p.goto(pathToFileURL(root + '/' + v + '-offline/index.html').href + q)
      await p.waitForSelector('.capture canvas[data-phase]')
      const before = await save()
      if (!await p.locator('.capture-panel').count()) await p.keyboard.press('Backquote')
      for (const [key, text] of [['Space','FROZEN'],['f','Camera free'],['f','Camera fp'],['o','Camera orbit']]) {
        await p.keyboard.press(key)
        await p.locator('.capture-panel').filter({hasText:text}).waitFor()
      }
      assert.deepEqual(await save(), before)
    })
    await run(v + ' interrupted load', async ({ p, home, save, click, live }) => {
      const path = v === 'vale' ? '**/vale-*.vpk' : '**/Arena-*.js'
      let held
      const started = new Promise(resolve => {
        p.route(path, route => { held = route; resolve() }, { times: 1 })
      })
      await home(v)
      const before = await save()
      await click('Shooting Range')
      await Promise.race([started, p.waitForTimeout(15000).then(() => { throw Error('request never started') })])
      await p.reload()
      await held.abort()
      await p.waitForSelector('.front')
      await click('Shooting Range')
      await live()
      assert.deepEqual(await save(), before)
    })
    await run(v + ' context restore', async ({ p, home, click, live, save }) => {
      await home(v)
      const before = await save()
      await click('Shooting Range')
      await live()
      await p.waitForFunction(() => +document.querySelector('canvas').dataset.time > 0.5)
      const t = await p.evaluate(() => {
        window.oldField = document.querySelector('canvas')
        window.ext = window.oldField.getContext('webgl2').getExtension('WEBGL_lose_context')
        window.ext.loseContext()
        return +window.oldField.dataset.time
      })
      await p.getByText('Field offline').waitFor()
      await p.evaluate(() => window.ext.restoreContext())
      await live()
      await p.waitForFunction(t => +document.querySelector('canvas').dataset.time > t, t)
      assert.deepEqual(await save(), before)
    })
    await run(v + ' transitions', async ({ p, home, click, live, save, button }) => {
      await p.addInitScript(() => {
        const next = crypto.getRandomValues.bind(crypto)
        crypto.getRandomValues = a => a instanceof Uint32Array && a.length === 1 ? a.fill(8119) : next(a)
      })
      await home(v)
      const before = await save()
      for (const [screen, start] of [['Practice','Start drill'], ['Shooting Range'], ['Daily Breakout',"Play today's match"], ['Quick Match','Start match']]) {
        await click(screen)
        if (start) await click(start)
        await live()
        if (screen === 'Quick Match') {
          await button('Replay point').click({ timeout:240000 })
          for (const [camera, time] of [['Player view','1'],['Overhead','0.5'],['Sideline','1']]) {
            await click('Replay camera')
            await p.getByText(camera, {exact:true}).waitFor()
            await p.getByLabel('Replay timeline').fill(time)
            await click('Replay speed')
          }
          await click('Close replay')
          await click('Next point')
          await live()
        }
        await p.keyboard.press('p')
        if (start) { await click('Leave match'); await click('Leave') }
        else await click('Leave range')
        await p.waitForSelector('.front')
        assert.deepEqual(await save(), before)
      }
    })
    await run(v + ' graphics retry', async ({ p, home, save, live, click }) => {
      await p.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext
        window.blockGL = true
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return window.blockGL && type.startsWith('webgl') ? null : get.call(this, type, ...args)
        }
      })
      await home(v)
      const before = await save()
      await click('Shooting Range')
      await p.getByText('Field offline').waitFor()
      await p.evaluate(() => { window.blockGL = false })
      await click('Retry field')
      await live()
      assert.deepEqual(await save(), before)
    })
    await run(v + ' asset retry', async ({ p, home, click, live, save }) => {
      const path = v === 'vale' ? '**/vale-*.vpk' : '**/Arena-*.js'
      let blocked = true, failures = 0
      await p.route(path, route => {
        if (!blocked) return route.continue()
        failures++
        return route.fulfill({ status: 503, body: 'offline' })
      })
      await home(v)
      const before = await save()
      await click('Shooting Range')
      await p.getByText(/Could not load the field/).waitFor()
      assert.ok(failures)
      blocked = false
      await click('Retry')
      await live()
      assert.deepEqual(await save(), before)
    })
  }
  await run('cross saves', async ({ p, home, click, save, button, assets }) => {
    await home('stock')
    const initial = await save()
    const old = { ...structuredClone(initial), name: 'Archive', xp: [5500, 110, 200, 300, 400], tags: [9,8,7,6,5],
      games: 14, wins: 9, season: 3, trophies: 1, flip: true, field: 1, plan: 2,
      gear: { ...initial.gear, marker: 9, hand: -1, hopper: 2, color: 3 },
      results: [{ a: 0, b: 1, score: [2,1] }, { a: 2, b: 3, score: [0,2] }] }
    delete old.gear.fireMode
    delete old.settings.binds
    await p.getByTitle('Settings').click()
    await upload(p, old)
    await p.getByText(/Career imported/).waitFor()
    const migrated = await save()
    assert.deepEqual(migrated, { ...old, gear: { ...old.gear, fireMode: 'auto' }, settings: initial.settings })
    await home('vale')
    assert.deepEqual(await save(), migrated)
    await click('Loadout')
    await click('Style')
    await click('Champion')
    await click('Equip Champion')
    await click('Mask')
    await click('Crown')
    await click('Equip Crown')
    await click('Equipment')
    await click('Gold rush')
    await click('Equip Gold rush')
    const styled = { ...migrated, style: { team: 'gold', mask: 'crown', finish: 'alloy' } }
    assert.deepEqual(await save(), styled)
    for (const [v, slot] of [['stock',10], ['vale',11], ['stock',12]]) {
      await home(v)
      assert.deepEqual(await save(), styled)
      await click('Loadout')
      assert.equal(await button('Style').count(), +(v === 'vale'))
      await click('Next Marker')
      styled.gear.marker = slot
      await click('Equip')
      assert.deepEqual(await save(), styled)
    }
    await home('vale')
    assert.deepEqual(await save(), styled)
    await p.getByTitle('Settings').click()
    const [download] = await Promise.all([p.waitForEvent('download'), click('Export career')])
    assert.deepEqual(JSON.parse(readFileSync(await download.path())), styled)
    assert(assets.some(s => /vale-.*\.vpk/.test(s)))
  })
} finally {
  await browser.close()
  await server.close()
}
