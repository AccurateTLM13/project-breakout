import { createServer } from 'vite'
import { chromium } from 'playwright'
import { isolatePointer } from './isolated-input.mjs'
import assert from 'node:assert/strict'

const variant = process.argv[2]
assert(['stock', 'vale'].includes(variant))
process.env.VALE6F = variant === 'vale' ? '1' : '0'
const server = await createServer({ mode:'web', server:{ host:'127.0.0.1', port:0, ws:false, hmr:false, watch:null } })
await server.listen()
const browser = await chromium.launch({ args:['--enable-unsafe-swiftshader'] })
try {
  const ctx = await browser.newContext({ viewport:{ width:640, height:360 } })
  await isolatePointer(ctx)
  const page = await ctx.newPage(), errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/rig-fixture', r => r.fulfill({contentType:'text/html',body:'<!doctype html><body>'}))
  await page.goto(server.resolvedUrls.local[0] + 'rig-fixture')
  const cdp = await ctx.newCDPSession(page)
  const samples = await page.evaluate(async () => {
    await import('/@vite/env')
    const { loadArena } = await import('/src/arena/lazy.ts')
    await loadArena(true)
    return (await import('/tests/markerRig.ts')).sampleMarkers()
  })
  console.log(samples)
  assert.equal(samples.length, 13)
  for (let turn = 0; turn < 12; turn++) {
    const result = await page.evaluate(async turn => {
      const { loadArena } = await import('/src/arena/lazy.ts')
      const { setup, rookie } = await import('/src/sim/career.ts')
      const { styles } = await import('/src/sim/styles.ts')
      const { Match } = await import('/src/sim/match.ts')
      const { MARKERS, DT } = await import('/src/sim/content.ts')
      // Hold resources constant after cycling the catalog to separate caches from retention.
      turn = Math.min(turn, 5)
      const s = rookie()
      s.gear.hopper = turn % 3
      s.gear.color = turn % 4
      s.xp[0] = 5500
      s.style = Object.fromEntries(Object.entries(styles).map(([k,list]) => [k,list[turn % list.length].id]))
      s.settings.quality = 0
      const g = new Match(setup(s, 'range', 8119))
      const canvas = document.body.appendChild(document.createElement('canvas'))
      const Arena = await loadArena(true)
      const a = new Arena(canvas, g, s.settings)
      ;(window.refs ??= []).push(new WeakRef(a))
      const gl = a.renderer.getContext(), p = g.players[0]
      let worst = 0, checked = 0
      const anchor = a.scene.children.find(o => o.getObjectByName('Uniform'))?.getObjectByName('Marker')
      for (const [i,m] of MARKERS.entries()) {
        g.setMarker(i)
        g.step()
        g.step({ fire:true, swap:true })
        a.draw(g,s.settings,0,false,DT,g.seconds,1,0)
        if (p.fired !== g.seconds || gl.getError()) throw Error(m.name + ' draw/fire')
        if (!anchor) continue
        const kit = anchor.children[0]
        if (kit.name !== m.name) throw Error('Wrong slot ' + i + ': ' + kit.name)
        const pos = kit.children.find(o => o.name.startsWith('Anodized ')).geometry.attributes.position
        // Measure the actual front ring in world space, independent of rig muzzle metadata.
        let front = Infinity
        for (let n=0; n<pos.count; n++) front = Math.min(front,pos.getZ(n))
        const lo = kit.position.clone().setScalar(Infinity), hi = lo.clone().negate()
        for (let n=0; n<pos.count; n++) if (pos.getZ(n) < front + .0001) {
          const v = kit.position.clone().fromBufferAttribute(pos,n)
          lo.min(v)
          hi.max(v)
        }
        const tip = lo.lerp(hi,.5).applyMatrix4(kit.matrixWorld)
        worst = Math.max(worst, tip.distanceTo(p.exit))
        checked++
      }
      const info = { ...a.renderer.info.memory }
      a.dispose()
      canvas.remove()
      return { turn, style:s.style, info, checked, worst, lost:gl.isContextLost() }
    },turn)
    await cdp.send('HeapProfiler.collectGarbage')
    const memory = await cdp.send('Runtime.getHeapUsage')
    const retained = await page.evaluate(() => window.refs.filter(r => r.deref()).length)
    console.log(JSON.stringify({ ...result, turn, retained, memory }))
    if (turn === 11) assert.equal(retained, 0)
    assert.equal(result.checked, variant === 'vale' ? 13 : 0)
    assert.ok(result.lost && result.worst < 1e-5)
  }
  assert.deepEqual(errors, [])
  console.log('PASS',variant)
} finally {
  await browser.close()
  await server.close()
}
