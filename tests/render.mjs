// Developer visual harness: use the normal simulation and renderer at controlled instants.
import { isolatePointer } from './isolated-input.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
const url = process.argv[2] || 'http://localhost:5173'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1200, height: 720 } })
await isolatePointer(page)
const errors = []
page.on('pageerror', e => errors.push(String(e)))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 1600))
})
mkdirSync('reports/screens', { recursive: true })
try {
  await page.goto(url)
  await page.waitForSelector('.front')
  await page.evaluate(async () => {
    const [{ Arena }, { Match }, { exhibition }, { defaultSettings }] = await Promise.all([
      import('/src/arena/Arena.ts'),
      import('/src/sim/match.ts'),
      import('/src/sim/content.ts'),
      import('/src/sim/career.ts'),
    ])
    await document.fonts.ready
    const canvas = document.createElement('canvas')
    Object.assign(canvas.style, { position: 'fixed', inset: 0, width: '100vw', height: '100vh' })
    document.body.append(canvas)
    const g = new Match({ ...exhibition(8244), watch: true })
    const prefs = { ...defaultSettings(), quality: 2 }
    const arena = new Arena(canvas, g, prefs)
    window.release = () => arena.dispose()
    window.render = (frame, id, quality = 2) => {
      prefs.quality = quality
      while (g.phase === 'ready' || (g.phase === 'live' && g.ticks < frame)) {
        g.step()
        for (const event of g.effects) if (event.kind === 'paint') arena.impact(event.hit, g.seconds)
      }
      if (id === -2) {
        const p = g.players[0],
          o = g.players[6]
        for (const actor of [p, o]) {
          actor.lean = actor.vx = actor.vz = actor.motion = actor.reload = actor.stride = 0
          actor.pose = 'Stand'
          actor.height = 1.58
          actor.hand = 1
          actor.focus = false
        }
        p.x = 5
        p.z = 14
        p.yaw = 0
        p.pitch = -0.11
        p.alive = true
        p.sync(g.field)
        o.alive = true
        o.x = 4.68
        o.z = 11
        o.pitch = 0
        o.yaw = Math.PI
        o.sync(g.field)
      }
      arena.draw(g, prefs, id < 0 ? 0 : id, id === -1, 0.13, g.seconds)
      const gl = arena.renderer.getContext()
      const pixels = new Uint8Array(4 * 4 * 4)
      gl.readPixels(canvas.width >> 1, canvas.height >> 1, 4, 4, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      const lit = pixels.some((channel, i) => i % 4 !== 3 && channel > 2)
      return { quality, width: canvas.width, live: g.players.filter(p => p.alive).length,
        calls: arena.calls, triangles: arena.triangles, shadows: arena.renderer.shadowMap.enabled,
        dynamic: arena.renderer.shadowMap.autoUpdate, lit, error: gl.getError() }
    }
  })
  await page.waitForTimeout(800)
  for (const [label, t, id, quality] of [
    ['break', 25, 0],
    ['angle', 78, 1],
    ['top', 180, -1],
    ['push', 315, 0],
    ['athlete', 322, -2],
    ['performance', 322, -2, 0],
    ['balanced', 322, -2, 1],
    ['restored', 322, -2, 2],
  ]) {
    const result = await page.evaluate(args => window.render(...args), [t, id, quality ?? 2])
    console.log(label, t, result)
    assert.deepEqual(errors, [])
    assert.equal(result.error, 0)
    assert.ok(result.lit, 'empty center patch')
    assert.equal(result.shadows, quality !== 0)
    assert.equal(result.dynamic, (quality ?? 2) === 2)
    assert.ok(result.calls > 0 && result.triangles > 0)
    await page.waitForTimeout(280)
    await page.screenshot({ path: `reports/screens/${label}.jpg`, quality: 92 })
  }
  await page.evaluate(() => window.release())
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
